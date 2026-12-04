(() => {
  'use strict';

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

  window.snowfallReplyWire = Object.freeze({ discard, contentType, httpError, safeMessage, notify, sseEvents, callerAborted });
})();
