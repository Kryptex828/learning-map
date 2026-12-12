// IndexedDB store: one database, one object store per module, records {id, updatedAt, deleted?, ...}.
// The shell owns the DB version: it is derived from the module list so adding a module upgrades once.
const DB_NAME = 'app';
let db = null;

const idbp = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

// version = 1 + number of stores ever added; stores are only created, never removed (no data loss).
export async function open(moduleIds, { name = DB_NAME } = {}) {
  const probe = await new Promise((res) => {
    const r = indexedDB.open(name);
    r.onsuccess = () => { const d = r.result; const v = d.version; const have = [...d.objectStoreNames]; d.close(); res({ v, have }); };
    r.onerror = () => res({ v: 0, have: [] });
  });
  const want = ['meta', ...moduleIds.map((id) => 'm_' + id)];
  const missing = want.filter((s) => !probe.have.includes(s));
  const version = missing.length ? probe.v + 1 : Math.max(probe.v, 1);
  db = await new Promise((res, rej) => {
    const r = indexedDB.open(name, version);
    r.onupgradeneeded = () => { for (const s of missing) r.result.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('Close other tabs of this app and reload'));
  });
  db.onversionchange = () => { db.close(); location.reload(); };
  return db;
}

const tx = (store, mode = 'readonly') => db.transaction(store, mode).objectStore(store);

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// Per-module API. Reads hide tombstones unless asked.
export function forModule(id) {
  const name = 'm_' + id;
  return {
    async all({ withDeleted = false } = {}) {
      const rows = await idbp(tx(name).getAll());
      return withDeleted ? rows : rows.filter((r) => !r.deleted);
    },
    async get(rid) { return idbp(tx(name).get(rid)); },
    async put(rec) {
      const row = { ...rec, id: rec.id || newId(), updatedAt: Date.now() };
      await idbp(tx(name, 'readwrite').put(row));
      return row;
    },
    // soft delete so undo and sync work; purge() removes for real after the undo window
    async remove(rid) { const r = await this.get(rid); if (r) await this.put({ ...r, deleted: true }); },
    async restore(rid) { const r = await this.get(rid); if (r) await this.put({ ...r, deleted: false }); },
    async purge(olderThanMs = 30 * 864e5) {
      const rows = await this.all({ withDeleted: true });
      const cutoff = Date.now() - olderThanMs;
      for (const r of rows) if (r.deleted && r.updatedAt < cutoff) await idbp(tx(name, 'readwrite').delete(r.id));
    },
    async replaceAll(rows) { // used by import; keeps tombstones
      const s = tx(name, 'readwrite');
      await idbp(s.clear());
      for (const r of rows) await idbp(db.transaction(name, 'readwrite').objectStore(name).put(r));
    },
  };
}

export const meta = {
  async get(key, fallback) { const r = await idbp(tx('meta').get(key)); return r ? r.value : fallback; },
  async set(key, value) { await idbp(tx('meta', 'readwrite').put({ key, value })); },
};

// Ask the browser not to evict our data. Chrome decides silently; call from a user gesture.
export async function persist() {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function usage() {
  if (!navigator.storage?.estimate) return null;
  const { usage: used, quota } = await navigator.storage.estimate();
  return { used, quota };
}
