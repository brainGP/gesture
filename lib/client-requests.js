import {serverUrl} from './client-server.js';

// Private responses are only shared while in flight, never persisted or reused
// as proof of authentication. Only the small public leaderboard has a memory TTL.
export function createReadClient({fetcher = (...args) => fetch(...args), now = Date.now} = {}) {
  const entries = new Map();
  let generation = 0;
  function invalidate() { generation++; entries.clear(); }
  function read(path, {ttlMs = 0, force = false, guest = false} = {}) {
    const entry = entries.get(path);
    if (!force && entry && (entry.pending || entry.expiresAt > now())) return entry.promise;
    if (force && entry?.pending) return entry.promise;
    const version = generation, current = {pending: true};
    current.promise = (async () => {
      const response = await fetcher(`${serverUrl}${path}`, {credentials: 'include', cache: ttlMs && !force ? 'default' : 'no-store'});
      const data = await response.json();
      if (version !== generation) throw new Error('Account changed. Please try again.');
      if (guest && response.status === 401) return {account: null};
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
      current.expiresAt = now() + ttlMs;
      return data;
    })().finally(() => {
      current.pending = false;
      if (entries.get(path) === current && (!ttlMs || !current.expiresAt)) entries.delete(path);
    });
    entries.set(path, current);
    return current.promise;
  }
  return {read, invalidate};
}
const client = createReadClient();
export const readAccount = () => client.read('/api/auth/me', {guest: true});
export const readLeaderboard = (force = false) => client.read('/api/leaderboard', {ttlMs: 10000, force});
export const invalidateReads = () => client.invalidate();

export function announceAccountChange() {
  invalidateReads();
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('handplay:account-change'));
  // Contains no account ID, token, email or other private data.
  try { window.localStorage.setItem('handplay-auth-revision', `${Date.now()}:${Math.random()}`); } catch {}
}
export function subscribeAccountChange(callback) {
  if (typeof window === 'undefined') return () => {};
  const changed = () => { invalidateReads(); callback(); };
  const storage = event => { if (event.key === 'handplay-auth-revision') changed(); };
  window.addEventListener('handplay:account-change', changed);
  window.addEventListener('storage', storage);
  return () => { window.removeEventListener('handplay:account-change', changed); window.removeEventListener('storage', storage); };
}
