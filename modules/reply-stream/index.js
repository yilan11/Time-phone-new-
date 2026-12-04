(() => {
  'use strict';

  const MODE_KEY = 'snowfall-reply-mode-v1';
  const STREAM_FALLBACK = [400, 415, 422, 501];
  const NO_TEXT = '接口没有返回可显示的文字，请检查模型是否支持 Chat Completions。';

  const defaults = Object.freeze({ stream: true, keepAlive: false });

  function validRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(defaults).every(field => !Object.hasOwn(value, field) || typeof value[field] === 'boolean');
  }

  function readMode() {
    try {
      const raw = window.localStorage.getItem(MODE_KEY);
      if (raw === null) return { mode: defaults, protected: false };
      const value = JSON.parse(raw);
      if (validRecord(value)) return { mode: { ...defaults, ...value }, protected: false };
    } catch {
      // Unreadable settings must survive a session that cannot interpret them.
    }
    return { mode: defaults, protected: true };
  }

  const saved = readMode();
  let replyMode = saved.mode;

  function mountSettings() {
    const form = document.getElementById('apiForm');
    if (!form) return;

    const fieldset = document.createElement('fieldset');
    fieldset.className = 'reply-mode';
    const legend = document.createElement('legend');
    legend.textContent = '回复方式';
    fieldset.append(legend);

    const status = document.createElement('p');
    status.id = 'replyModeStatus';
    status.className = 'hint';
    status.setAttribute('role', 'status');
    if (saved.protected) {
      status.textContent = '回复方式设置无法读取，已暂停保存以保护原值。';
    }

    function addOption(field, id, title, description) {
      const label = document.createElement('label');
      label.htmlFor = id;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = id;
      checkbox.setAttribute('role', 'switch');
      checkbox.checked = replyMode[field];
      checkbox.disabled = saved.protected;
      const hint = document.createElement('small');
      hint.className = 'hint';
      hint.id = id + 'Hint';
      hint.textContent = description;
      checkbox.setAttribute('aria-describedby', hint.id);
      label.append(checkbox, ' ' + title, hint);
      fieldset.append(label);

      checkbox.addEventListener('change', () => {
        if (saved.protected) {
          checkbox.checked = replyMode[field];
          return;
        }
        const next = { ...replyMode, [field]: checkbox.checked };
        try {
          window.localStorage.setItem(MODE_KEY, JSON.stringify(next));
          replyMode = next;
          status.textContent = '已保存。';
        } catch {
          checkbox.checked = replyMode[field];
          status.textContent = '保存失败';
        }
      });
    }

    addOption('stream', 'replyStream', '流式输出',
      '开：回复逐字出现（默认）；关：等完整回复后一次显示。服务商不支持流式时会自动改用非流式重试一次。');
    fieldset.append(status);
    form.append(fieldset);
  }

  function discard(response) {
    try {
      response.body?.cancel().catch(() => {});
    } catch {
      // The body may already be closed or locked.
    }
  }

  function contentType(response) {
    return (response.headers.get('Content-Type') || '').toLowerCase();
  }

  function httpError(status) {
    const error = new Error('接口返回 HTTP ' + status + '。');
    error.status = status;
    return error;
  }

  function safeMessage(value, key, fallback) {
    if (typeof value !== 'string' || !value) return fallback;
    return typeof key === 'string' && key ? value.split(key).join('［已隐藏］') : value;
  }

  function notify(callback, text) {
    try {
      if (typeof callback === 'function') callback(text);
    } catch {
      // UI callbacks must not interrupt transport or job cleanup.
    }
  }

  function parseEvent(raw) {
    const text = raw.trim();
    if (!text || text === '[DONE]') return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }

  function* decodeEvent(lines) {
    if (!lines.length) return;
    const value = parseEvent(lines.join('\n'));
    if (value !== undefined) {
      yield value;
    } else if (lines.length > 1) {
      // Also accept providers that omit blank lines between JSON data lines.
      for (const line of lines) {
        const item = parseEvent(line);
        if (item !== undefined) yield item;
      }
    }
  }

  async function* sseEvents(body) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let lines = [];
    let ended = false;
    try {
      while (!ended) {
        const { done, value } = await reader.read();
        ended = done;
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });

        let start = 0;
        for (let i = 0; i < buffer.length; i++) {
          const char = buffer[i];
          if (char !== '\n' && char !== '\r') continue;
          if (char === '\r' && i + 1 === buffer.length && !done) break;
          const line = buffer.slice(start, i);
          if (char === '\r' && buffer[i + 1] === '\n') i++;
          start = i + 1;

          if (line === '') {
            yield* decodeEvent(lines);
            lines = [];
          } else if (line.startsWith('data:')) {
            lines.push(line.slice(5).replace(/^ /, ''));
          }
        }
        buffer = buffer.slice(start);
      }
      if (buffer.startsWith('data:')) lines.push(buffer.slice(5).replace(/^ /, ''));
      yield* decodeEvent(lines);
    } finally {
      if (!ended) {
        try {
          reader.cancel().catch(() => {});
        } catch {
          // The stream may already be closed.
        }
      }
      reader.releaseLock();
    }
  }

  function callerAborted(error, signal) {
    return signal?.aborted && error?.name === 'AbortError';
  }

  function requireText(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Error(NO_TEXT);
    return text;
  }

  function deltaReporter(callback) {
    let full = '';
    let last = -Infinity;
    let timer = null;

    function clear() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }

    function emit() {
      clear();
      last = Date.now();
      notify(callback, full);
    }

    return {
      update(text) {
        if (typeof callback !== 'function') return;
        full = text;
        const wait = 50 - (Date.now() - last);
        if (wait <= 0) emit();
        else if (timer === null) timer = setTimeout(emit, wait);
      },
      finish(text) {
        full = text;
        emit();
      },
      clear
    };
  }

  async function readDirectStream(response, opts) {
    let full = '';
    const delta = deltaReporter(opts.onDelta);
    try {
      for await (const event of sseEvents(response.body)) {
        if (event?.error && typeof event.error === 'object') {
          throw new Error('接口返回错误：' +
            safeMessage(event.error.message, opts.key, '未知错误'));
        }
        const choice = event?.choices?.[0];
        const text = [choice?.delta?.content, choice?.message?.content, choice?.text]
          .find(value => typeof value === 'string');
        if (text) {
          full += text;
          delta.update(full);
        }
      }
      requireText(full);
      delta.finish(full);
      return full;
    } finally {
      delta.clear();
    }
  }

  function directRequest(opts, stream) {
    return fetch(opts.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + opts.key,
        Accept: stream ? 'text/event-stream' : 'application/json'
      },
      body: JSON.stringify({ model: opts.model, messages: opts.messages, stream }),
      credentials: 'omit',
      redirect: 'error',
      signal: opts.signal
    });
  }

  async function completeDirect(opts, stream) {
    let response;
    try {
      response = await directRequest(opts, stream);
      if (stream && !response.ok && STREAM_FALLBACK.includes(response.status)) {
        discard(response);
        notify(opts.onStatus, '该接口不支持流式输出，已改用普通方式。');
        stream = false;
        response = await directRequest(opts, false);
      }
    } catch (error) {
      if (callerAborted(error, opts.signal)) throw error;
      throw new Error('网络请求失败，可能是跨域限制、地址错误或网络不可用。');
    }

    if (!response.ok) {
      discard(response);
      throw httpError(response.status);
    }
    if (stream && contentType(response).includes('text/event-stream')) {
      return readDirectStream(response, opts);
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      if (callerAborted(error, opts.signal)) throw error;
      throw new Error('接口回复格式无法读取。');
    }
    return requireText(data?.choices?.[0]?.message?.content);
  }

  function complete(opts) {
    return completeDirect(opts, replyMode.stream);
  }

  window.snowReply = Object.freeze({ complete, validRecord });
  document.addEventListener('DOMContentLoaded', mountSettings, { once: true });
})();
