const KEY = 'solon:v1';
const APP = 'solon';

export const DEFAULT_SETTINGS = { notation: 'latin', sound: true, labels: true, strictOctave: true };

const blank = () => ({ version: 1, currentUserId: null, users: {} });

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (!d || typeof d.users !== 'object') return blank();
    for (const id of Object.keys(d.users)) d.users[id] = normalizeUser(d.users[id]);
    return d;
  } catch {
    return blank();
  }
}

let db = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch (e) {
    console.warn('No se pudo guardar el progreso', e);
    return false;
  }
}

export function normalizeUser(u = {}) {
  return {
    id: String(u.id || newId()),
    name: String(u.name || 'Jugador').trim().slice(0, 24) || 'Jugador',
    avatar: typeof u.avatar === 'string' ? u.avatar.slice(0, 8) : '🎵',
    createdAt: Number(u.createdAt) || Date.now(),
    xp: Math.max(0, Number(u.xp) || 0),
    levels: typeof u.levels === 'object' && u.levels ? u.levels : {},
    stats: { correct: 0, wrong: 0, bestStreak: 0, played: 0, midiUsed: false, ...(u.stats || {}) },
    achievements: typeof u.achievements === 'object' && u.achievements ? u.achievements : {},
    daily: { last: null, streak: 0, ...(u.daily || {}) },
    settings: { ...DEFAULT_SETTINGS, ...(u.settings || {}) },
  };
}

const newId = () => `u_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const listUsers = () => Object.values(db.users).sort((a, b) => a.createdAt - b.createdAt);
export const getUser = (id) => db.users[id] || null;
export const currentUser = () => getUser(db.currentUserId);

export function setCurrent(id) {
  db.currentUserId = id;
  save();
}

export function createUser(name, avatar) {
  const u = normalizeUser({ id: newId(), name, avatar });
  db.users[u.id] = u;
  save();
  return u;
}

export function deleteUser(id) {
  delete db.users[id];
  if (db.currentUserId === id) db.currentUserId = null;
  save();
}

export function resetProgress(id) {
  const u = db.users[id];
  if (!u) return;
  db.users[id] = normalizeUser({ id: u.id, name: u.name, avatar: u.avatar, createdAt: u.createdAt, settings: u.settings });
  save();
}

/* ---------- Exportar / importar ---------- */

export function exportPayload(user) {
  return JSON.stringify({ app: APP, version: 1, exportedAt: new Date().toISOString(), user });
}

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export const exportCode = (user) => `SL1:${toBase64(exportPayload(user))}`;

/** Acepta el contenido de un archivo .json o un código «SL1:…». Lanza un error si no es válido. */
export function parseImport(text) {
  let raw = String(text || '').trim();
  if (!raw) throw new Error('No hay datos que importar.');
  if (!raw.startsWith('{')) {
    try {
      raw = fromBase64(raw.replace(/^(SL1|NV1):/, '').replace(/\s+/g, ''));
    } catch {
      throw new Error('El código no es válido.');
    }
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('Los datos no son válidos. Revisa el archivo o el código.');
  }
  if (![APP, 'notaventura'].includes(data?.app) || !data.user?.id) throw new Error('Estos datos no son de Solon.');
  return normalizeUser(data.user);
}

function mergeUsers(a, b) {
  const m = normalizeUser(a);
  m.xp = Math.max(a.xp, b.xp);
  for (const [id, lb] of Object.entries(b.levels)) {
    const la = m.levels[id];
    m.levels[id] = la
      ? { stars: Math.max(la.stars || 0, lb.stars || 0), best: Math.max(la.best || 0, lb.best || 0), plays: Math.max(la.plays || 0, lb.plays || 0) }
      : lb;
  }
  for (const k of ['correct', 'wrong', 'bestStreak', 'played']) m.stats[k] = Math.max(a.stats[k] || 0, b.stats[k] || 0);
  m.stats.midiUsed = a.stats.midiUsed || b.stats.midiUsed;
  for (const [id, t] of Object.entries(b.achievements)) m.achievements[id] = Math.min(m.achievements[id] || Infinity, t);
  if ((b.daily.last || '') > (a.daily.last || '')) m.daily = { ...b.daily };
  return m;
}

/** mode: 'merge' | 'replace' | 'copy' */
export function importUser(user, mode = 'replace') {
  const existing = db.users[user.id];
  let result;
  if (mode === 'copy' && existing) result = normalizeUser({ ...user, id: newId(), name: `${user.name} (copia)`, createdAt: Date.now() });
  else if (mode === 'merge' && existing) result = mergeUsers(existing, user);
  else result = normalizeUser(user);
  db.users[result.id] = result;
  save();
  return result;
}
