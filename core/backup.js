// Export, import and merge. Format: {app, version, exportedAt, user, modules: {id: {schemaVersion, records}}}
import { forModule, meta } from './store.js';

export const FORMAT = 1;

// Pure: newest updatedAt wins per id; tombstones are records like any other. Returns merged array and counts.
export function mergeRecords(local, incoming) {
  const byId = new Map(local.map((r) => [r.id, r]));
  let added = 0, updated = 0, kept = 0;
  for (const r of incoming) {
    const cur = byId.get(r.id);
    if (!cur) { byId.set(r.id, r); added++; }
    else if ((r.updatedAt || 0) > (cur.updatedAt || 0)) { byId.set(r.id, r); updated++; }
    else kept++;
  }
  return { records: [...byId.values()], added, updated, kept };
}

// Pure: validate shape before touching any data.
export function validate(data) {
  if (!data || typeof data !== 'object') return 'Not a backup file';
  if (data.format !== FORMAT) return 'Unknown backup version ' + data.format;
  if (!data.modules || typeof data.modules !== 'object') return 'Backup has no modules';
  for (const [id, m] of Object.entries(data.modules)) {
    if (!Array.isArray(m.records)) return `Module ${id} has no records`;
    if (m.records.some((r) => !r || typeof r.id !== 'string')) return `Module ${id} has a record without an id`;
  }
  return null;
}

export async function build(mods, appName, user) {
  const out = { app: appName, format: FORMAT, exportedAt: new Date().toISOString(), user, modules: {} };
  for (const m of mods) out.modules[m.id] = { schemaVersion: m.schemaVersion || 1, records: await forModule(m.id).all({ withDeleted: true }) };
  return out;
}

export async function exportFile(mods, appName, user) {
  const data = await build(mods, appName, user);
  const name = `${appName}-backup-${data.exportedAt.slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); await meta.set('lastBackup', Date.now()); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  await meta.set('lastBackup', Date.now());
  return 'downloaded';
}

// Dry run first: returns counts per module without writing.
export async function plan(data, mods) {
  const err = validate(data);
  if (err) throw new Error(err);
  const report = {};
  for (const m of mods) {
    const inc = data.modules[m.id]; if (!inc) continue;
    const records = migrate(m, inc);
    const { added, updated, kept } = mergeRecords(await forModule(m.id).all({ withDeleted: true }), records);
    report[m.id] = { added, updated, kept };
  }
  return report;
}

export async function apply(data, mods) {
  const err = validate(data);
  if (err) throw new Error(err);
  for (const m of mods) {
    const inc = data.modules[m.id]; if (!inc) continue;
    const store = forModule(m.id);
    const { records } = mergeRecords(await store.all({ withDeleted: true }), migrate(m, inc));
    await store.replaceAll(records);
  }
}

// Run record-level migrations from the backup's schemaVersion up to the module's current one.
export function migrate(mod, inc) {
  let recs = inc.records;
  for (let v = (inc.schemaVersion || 1) + 1; v <= (mod.schemaVersion || 1); v++) {
    const fn = mod.migrations?.[v];
    if (fn) recs = recs.map(fn);
  }
  return recs;
}
