'use strict';

// Pure session helpers for AuthContext (no React Native imports, testable in node).

const APP_STORAGE_PREFIX = '@afroeat';
const {parseStorageKey,isValidStoredRecoveryEntry} = require('./orderRecovery.cjs');
// Device preferences that are not tied to an account survive logout.
// Installation marker is non-secret, not an account identifier. It survives
// logout/full account cleanup to reject an orphan native vault or legacy token.
const PRESERVED_STORAGE_KEYS = ['@afroeat_language', '@afroeat_installation_v2'];

// Static fallback when AsyncStorage.getAllKeys is unavailable.
const FALLBACK_SESSION_KEYS = [
  '@afroeat_user',
  '@afroeat_token',
  '@afroeat_selected_role',
  '@afroeat_cart_v2',
];

const selectAppStorageKeys = (keys, {preserveRecovery=true}={}) =>
  (Array.isArray(keys) ? keys : []).filter(
    (key) =>
      typeof key === 'string' &&
      key.startsWith(APP_STORAGE_PREFIX) &&
      !PRESERVED_STORAGE_KEYS.includes(key) && (!preserveRecovery || !parseStorageKey(key))
  );

// Removes account data; preserves only opaque recovery records on ordinary logout.
const clearAppStorage = async (storage, {preserveRecovery=true}={}) => {
  let keys = FALLBACK_SESSION_KEYS;
  try {
    const all = await storage.getAllKeys();
    keys = Array.from(new Set([...FALLBACK_SESSION_KEYS, ...selectAppStorageKeys(all,{preserveRecovery})]));
    if (preserveRecovery) {
      for (const k of Array.isArray(all)?all:[]) {
        if (!parseStorageKey(k)) continue;
        try { if (!isValidStoredRecoveryEntry(k, await storage.getItem(k))) keys.push(k); }
        catch { /* Unreadable recognized key retained, no blind delete. */ }
      }
    }
  } catch {
    // keep the static fallback list
  }
  try {
    await storage.multiRemove(keys);
  } catch (error) {
    // Retry removal per key if the adapter's batch operation fails. A failure
    // must still propagate; callers cannot announce successful durable logout.
    if (typeof storage.removeItem !== 'function') throw error;
    const results = await Promise.allSettled(keys.map(key => storage.removeItem(key)));
    if (results.some(result => result.status === 'rejected')) throw error;
  }
  return keys;
};

// Outcome of revalidating the stored session against GET /users/me.
//   'unauthorized' -> log out; 'keep' -> network/server error, keep local state.
const classifyRevalidationError = (error) =>
  Number(error?.status) === 401 ? 'unauthorized' : 'keep';

// Server is the source of truth for role / accountStatus; keep other local fields.
const mergeServerProfile = (localUser, serverUser) => ({
  ...(localUser || {}),
  ...(serverUser || {}),
  _id: serverUser?._id || localUser?._id,
});

// Clear in-memory authorization immediately, irrespective of disk/storage errors.
const failClosedSignOut = async ({reset, clear}) => {
  reset();
  try { await clear(); return true; }
  catch { return false; }
};

const serializeCachedIdentity = user => JSON.stringify({_id: String(user?._id || '')});

// Both stores must be attempted even when one fails. Never announce durable
// logout when either the token vault or app-storage cleanup failed.
const clearSessionStorage = async (storage, tokenStore, options) => {
  let tokenFailed = false;
  try { await tokenStore.clear(); } catch { tokenFailed = true; }
  try { await clearAppStorage(storage, options); }
  catch { tokenFailed = true; }
  if (tokenFailed) throw new Error('Nettoyage local de la session incomplet.');
};

// A native logout first invalidates the marker (crash-safe local lock), then
// tries the exact remote revocation, then always attempts durable local purge.
// No JWT is ever written to a retry queue. Web keeps legacy behavior for now.
const finishSessionLogout = async ({storage, tokenStore, token, revoke, serverRejected=false, options}) => {
  let remoteRevocation = tokenStore.isNative ? (token ? 'unconfirmed' : 'no-token') : 'not-applicable';
  if (tokenStore.isNative) {
    try { await tokenStore.invalidate(); } catch { /* still attempt revocation + erasure */ }
    if (token && serverRejected) remoteRevocation = 'session-rejected';
    else if (token) {
      try { if (await revoke(token)) remoteRevocation = 'confirmed'; } catch {}
    }
  }
  let localCleared = false;
  try { await clearSessionStorage(storage, tokenStore, options); localCleared = true; } catch {}
  return {localCleared,remoteRevocation};
};

module.exports = {
  selectAppStorageKeys,
  clearAppStorage,
  clearSessionStorage,
  finishSessionLogout,
  classifyRevalidationError,
  mergeServerProfile,
  failClosedSignOut,
  serializeCachedIdentity,
  PRESERVED_STORAGE_KEYS,
  FALLBACK_SESSION_KEYS,
};
