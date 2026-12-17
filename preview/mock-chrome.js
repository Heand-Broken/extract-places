(function () {
  const local = Object.create(null), session = Object.create(null), listeners = [];
  const area = (store) => ({
    async get(keys) {
      if (keys == null) return { ...store };
      if (typeof keys === 'string') return { [keys]: store[keys] };
      if (Array.isArray(keys)) { const o = {}; for (const k of keys) o[k] = store[k]; return o; }
      const o = {}; for (const [k, v] of Object.entries(keys)) o[k] = store[k] ?? v; return o;
    },
    async set(obj) { Object.assign(store, obj); for (const fn of listeners) fn(obj, 'local'); },
    async remove(keys) { for (const k of (Array.isArray(keys) ? keys : [keys])) delete store[k]; },
  });

  const downloads = [];
  const originGrant = { granted: false };
  window.__PREVIEW_DOWNLOADS__ = downloads;

  window.chrome = {
    runtime: {
      id: 'preview', getURL: (p) => p,
      sendMessage: () => Promise.resolve(true),
      onMessage: { addListener() {}, removeListener() {} },
    },
    storage: {
      local: area(local), session: area(session),
      onChanged: { addListener: (fn) => listeners.push(fn), removeListener() {} },
    },
    permissions: {
      contains: async (q) => (q.origins || []).every((o) => o === '<all_urls>' && originGrant.granted),
      request: async (q) => {
        if ((q.origins || []).includes('<all_urls>')) originGrant.granted = true;
        return true;
      },
    },
    sidePanel: { setPanelBehavior: () => Promise.resolve(), open: () => Promise.resolve() },
    commands: { onCommand: { addListener() {} } },
    tabs: {
      query: async () => [{
        id: 1, windowId: 1, title: 'Senior Frontend Engineer — Northstar Labs',
        url: 'https://jobs.example.com/senior-frontend-engineer', active: true,
      }],
      update: async () => null, create: async () => null,
    },
    scripting: { executeScript: async () => [{ result: null }] },
    downloads: {
      download: async (opts) => { downloads.push(opts); return downloads.length; },
    },
  };
})();
