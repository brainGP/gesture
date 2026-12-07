const ROOM_KEY = 'hand-games-session';
const ROOM_TTL = 24 * 60 * 60 * 1000;

export function browserStorage(kind) {
  try { return typeof window === 'undefined' ? null : window[kind]; } catch { return null; }
}
export function readPreference(key) {
  try { return browserStorage('localStorage')?.getItem(key) ?? null; } catch { return null; }
}
export function writePreference(key, value) {
  try { browserStorage('localStorage')?.setItem(key, value); } catch { /* Storage may be disabled. */ }
}
function remove(storage, key) { try { storage?.removeItem(key); } catch {} }
function validRoom(value) {
  return value && typeof value.name === 'string' && value.name.length > 0 && value.name.length <= 40
    && (value.code === undefined || /^\d{6}$/.test(value.code))
    && (value.playerKey === undefined || (typeof value.playerKey === 'string' && value.playerKey.length <= 128));
}
export function saveRoomSession(value, {storage = browserStorage('sessionStorage'), now = Date.now()} = {}) {
  if (!validRoom(value)) return false;
  try {
    storage?.setItem(ROOM_KEY, JSON.stringify({version: 1, expiresAt: now + ROOM_TTL, value: {name: value.name, ...(value.code ? {code: value.code} : {}), ...(value.playerKey ? {playerKey: value.playerKey} : {})}}));
    return Boolean(storage);
  } catch { return false; }
}
export function readRoomSession({storage = browserStorage('sessionStorage'), legacy = browserStorage('localStorage'), now = Date.now()} = {}) {
  try {
    const current = storage?.getItem(ROOM_KEY);
    if (current) {
      const saved = JSON.parse(current);
      if (saved.version === 1 && Number.isFinite(saved.expiresAt) && saved.expiresAt > now && saved.expiresAt <= now + ROOM_TTL && validRoom(saved.value)) return saved.value;
      remove(storage, ROOM_KEY);
      return null;
    }
    // Move the old room token to tab-scoped storage only after a successful write.
    const old = legacy?.getItem(ROOM_KEY);
    if (!old) return null;
    const value = JSON.parse(old);
    if (!validRoom(value)) { remove(legacy, ROOM_KEY); return null; }
    if (saveRoomSession(value, {storage, now})) remove(legacy, ROOM_KEY);
    return value;
  } catch { remove(storage, ROOM_KEY); remove(legacy, ROOM_KEY); return null; }
}
export function clearRoomSession() {
  remove(browserStorage('sessionStorage'), ROOM_KEY);
  remove(browserStorage('localStorage'), ROOM_KEY);
}
