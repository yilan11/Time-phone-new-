/* Narrow read-only bridge for non-communications domains. Never expose mutable contact records. */
(() => {
  'use strict';

  const contacts = () => {
    try {
      const source = typeof comm !== 'undefined' && Array.isArray(comm.contacts) ? comm.contacts : [];
      return source.map(contact => Object.freeze({
        id: String(contact?.id || ''),
        name: String(contact?.name || ''),
        avatar: typeof contact?.avatar === 'string' ? contact.avatar : '',
        group: Boolean(contact?.group)
      }));
    } catch {
      return [];
    }
  };

  const profile = () => {
    try {
      const source = typeof comm !== 'undefined' && comm.profile && typeof comm.profile === 'object'
        ? comm.profile
        : {};
      return Object.freeze({
        name: String(source.name || '我'),
        account: String(source.account || ''),
        status: String(source.status || '')
      });
    } catch {
      return Object.freeze({ name: '我', account: '', status: '' });
    }
  };

  function rowsFor(contactId) {
    const source = typeof comm !== 'undefined' && Array.isArray(comm.contacts) ? comm.contacts : [];
    const contact = source.find(item => String(item?.id || '') === String(contactId || ''));
    return Array.isArray(contact?.messages) ? contact.messages : [];
  }

  // Count in place without exposing the source records or allocating message snapshots.
  function messageCounts(contactId, since, excludePrefix) {
    try {
      let total = 0;
      let todo = 0;
      for (const message of rowsFor(contactId)) {
        if (excludePrefix && String(message?.text || '').startsWith(excludePrefix)) continue;
        total++;
        const time = Number.isFinite(message?.time) ? message.time : 0;
        if (time > since) todo++;
      }
      return Object.freeze({ total, todo });
    } catch {
      return Object.freeze({ total: 0, todo: 0 });
    }
  }

  const messages = contactId => {
    try {
      const rows = rowsFor(contactId);
      return Object.freeze(rows.map(message => Object.freeze({
        text: String(message?.text || ''),
        mine: Boolean(message?.mine),
        time: Number.isFinite(message?.time) ? message.time : 0
      })));
    } catch {
      return Object.freeze([]);
    }
  };

  Object.defineProperty(window, 'snowfallCommRead', {
    configurable: false,
    enumerable: false,
    writable: false,
    value: Object.freeze({ contacts, profile, messages, messageCounts })
  });
})();
