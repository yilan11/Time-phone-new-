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

  const ICONS = {
    stream: '<svg viewBox="0 0 24 24"><path d="M4 7h11M4 12h16M4 17h8"/></svg>',
    keepAlive: '<svg viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 108.5 8.5"/><path d="M12 7.5V12l3 2M17 3.5h3.5V7"/></svg>'
  };

  function mountSettings() {
    const group = document.getElementById('setOtherGroup');
    if (!group || group.querySelector('.reply-toggle')) return;

    function addToggle(field, id, title, description) {
      const label = document.createElement('label');
      label.className = 'set-row reply-toggle';
      label.htmlFor = id;
      const icon = document.createElement('span');
      icon.className = 'set-ico';
      icon.innerHTML = ICONS[field];
      const text = document.createElement('span');
      text.className = 'set-txt';
      const name = document.createElement('b');
      name.textContent = title;
      const hint = document.createElement('small');
      hint.id = id + 'Hint';
      hint.textContent = saved.protected ? '设置无法读取，已暂停保存以保护原值。' : description;
      text.append(name, hint);
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = id;
      checkbox.className = 'reply-check';
      checkbox.checked = replyMode[field];
      checkbox.disabled = saved.protected;
      checkbox.setAttribute('aria-describedby', hint.id);
      label.append(icon, text, checkbox);
      group.append(label);

      checkbox.addEventListener('change', () => {
        if (saved.protected) {
          checkbox.checked = replyMode[field];
          return;
        }
        const next = { ...replyMode, [field]: checkbox.checked };
        try {
          window.localStorage.setItem(MODE_KEY, JSON.stringify(next));
          replyMode = next;
        } catch {
          checkbox.checked = replyMode[field];
          hint.textContent = '保存失败';
        }
      });
    }

    addToggle('stream', 'replyStream', '流式传输',
      '回复逐字出现；不支持时自动改为一次显示');
    addToggle('keepAlive', 'replyKeepAlive', '后台保活',
      '切走或关掉网页后继续生成；开启时消息和 key 经本站服务器转发');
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

  // Only use the same-origin diagnostic relay when the user allows server forwarding.
  // Explicit unavailable responses mean no upstream request was made.
  async function diagnose(base, key, diagnostic, model, signal, consent = false) {
    if (consent !== true || saved.protected || !replyMode.keepAlive) return null;
    const request = body => fetch('/api/reply-job', {
      method: 'POST', credentials: 'same-origin', redirect: 'error', signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body)
    });
    // No credential is sent until the same-origin server confirms the exact base.
    // Any capability failure is safe to fall back from: no upstream call was made.
    let capability;
    try {
      capability = await request({ diagnostic: 'capability', base });
      if (!capability.ok || capability.headers.get('X-Snow-Api-Diagnostic') !== '1') {
        discard(capability);
        return null;
      }
      if ((await capability.json())?.allowed !== true) return null;
    } catch (error) {
      if (callerAborted(error, signal)) throw error;
      return null;
    }
    const response = await request({ diagnostic, base, key, ...(model ? { model } : {}) });
    if (response.headers.get('X-Snow-Api-Diagnostic') === '1') {
      const value = await response.json();
      if (response.status === 400 && value?.error === 'diagnostic-unavailable') return null;
      if (!response.ok) throw httpError(response.status);
      return diagnostic === 'connection'
        ? { choices: value?.connected ? [{ message: {} }] : [] }
        : value;
    }
    // After submitting the key, an unrecognized response is ambiguous; never retry direct.
    discard(response);
    throw new Error('本站接口检测不可用；未自动重试，请检查设置后再试。');
  }

  window.snowReply = Object.freeze({ complete, validRecord, diagnose });
  if (document.readyState === 'complete') mountSettings();
  else window.addEventListener('load', mountSettings, { once: true });
  document.addEventListener('snowfall-settings-built', mountSettings);
})();
