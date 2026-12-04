(() => {
  'use strict';

  const MODE_KEY = 'snowfall-reply-mode-v1';
  const STREAM_FALLBACK = [400, 415, 422, 501];
  const NO_TEXT = '接口没有返回可显示的文字，请检查模型是否支持 Chat Completions。';

  const defaults = Object.freeze({ stream: true, keepAlive: true });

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

    function addOption(field, id, title, description, box = fieldset, note = status) {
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
      box.append(label);

      checkbox.addEventListener('change', () => {
        if (saved.protected) {
          checkbox.checked = replyMode[field];
          return;
        }
        const next = { ...replyMode, [field]: checkbox.checked };
        try {
          window.localStorage.setItem(MODE_KEY, JSON.stringify(next));
          replyMode = next;
          note.textContent = '已保存。';
        } catch {
          checkbox.checked = replyMode[field];
          note.textContent = '保存失败';
        }
      });
    }

    addOption('stream', 'replyStream', '流式输出',
      '开：回复逐字出现（默认）；关：等完整回复后一次显示。服务商不支持流式时会自动改用非流式重试一次。');
    fieldset.append(status);
    form.append(fieldset);

    const keepBox = document.createElement('fieldset');
    keepBox.className = 'reply-mode reply-keepalive';
    const keepLegend = document.createElement('legend');
    keepLegend.textContent = '后台保活';
    keepBox.append(keepLegend);
    const keepStatus = document.createElement('p');
    keepStatus.id = 'replyKeepAliveStatus';
    keepStatus.className = 'hint';
    keepStatus.setAttribute('role', 'status');
    addOption('keepAlive', 'replyKeepAlive', '后台保活',
      '开（默认）：切到别的 App 或关掉网页后，回复会继续生成，回来时自动出现。开启时消息和 key 会经本站服务器转给服务商，服务端暂存回复以便取回，密钥不写入记录；服务器不可用时自动改为直连。关：只在网页打开时生成回复。',
      keepBox, keepStatus);
    if (saved.protected) keepStatus.textContent = '后台保活设置无法读取，已暂停保存以保护原值。';
    keepBox.append(keepStatus);
    form.append(keepBox);
  }

  const { discard, contentType, httpError, safeMessage, notify, sseEvents, callerAborted } = window.snowfallReplyWire;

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
    const { stream, keepAlive } = replyMode;
    if (keepAlive && window.snowfallReplyJobs) {
      return window.snowfallReplyJobs.complete(opts, stream, completeDirect);
    }
    return completeDirect(opts, stream);
  }

  window.snowReply = Object.freeze({ complete, validRecord });
  document.addEventListener('DOMContentLoaded', mountSettings, { once: true });
})();
