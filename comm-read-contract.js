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

  const messages = contactId => {
    try {
      const source = typeof comm !== 'undefined' && Array.isArray(comm.contacts) ? comm.contacts : [];
      const contact = source.find(item => String(item?.id || '') === String(contactId || ''));
      const rows = Array.isArray(contact?.messages) ? contact.messages : [];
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
    value: Object.freeze({ contacts, profile, messages })
  });
})();
