'use strict';

const LEGACY_TOKEN_KEY = '@afroeat_token';
const INSTALLATION_KEY = '@afroeat_installation_v2';
const SECURE_TOKEN_KEY = 'afroeat.session.v2';
const isToken = value => typeof value === 'string' && value.trim() === value && value.length > 0;
const isInstallation = value => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const unavailable = () => Object.assign(new Error('Le stockage sécurisé de la session est indisponible.'), { code: 'SESSION_STORAGE_UNAVAILABLE' });
const serial = () => {
  let tail = Promise.resolve();
  return fn => { const next = tail.then(fn).catch(() => { throw unavailable(); }); tail = next.catch(() => {}); return next; };
};
const parseEnvelope = value => {
  if (typeof value !== 'string') return null;
  try {
    const obj = JSON.parse(value);
    if (obj?.v !== 2 || !isInstallation(obj.installation) || !isToken(obj.token)) return null;
    return obj;
  } catch { return null; }
};
const removeAndVerify = async (storage, key) => {
  await storage.removeItem(key);
  if ((await storage.getItem(key)) != null) throw unavailable();
};

// Web credentials are managed exclusively by the same-origin HttpOnly BFF.
// This defensive adapter never reads, restores or persists browser Bearers.
function createWebSessionTokenStore(storage) {
  const enqueue=serial();
  const refuse=async()=>{ throw unavailable(); };
  const clear=()=>enqueue(async()=>{
    await storage.removeItem(LEGACY_TOKEN_KEY);
    if((await storage.getAllKeys()).includes(LEGACY_TOKEN_KEY)) throw unavailable();
  });
  return {isNative:false,read:refuse,confirmRestored:refuse,persistVerified:refuse,
    invalidate:clear,clear};
}

// Native storage operations are serialized; all adapters are injected so
// interruption, failed readback and logout failure can be tested without an
// actual credential, device, Expo Go or remote API.
function createNativeSessionTokenStore({storage,secure,createInstallationId}) {
  const enqueue = serial();
  const deleteSecure = async () => {
    await secure.removeItem(SECURE_TOKEN_KEY);
    if ((await secure.getItem(SECURE_TOKEN_KEY)) != null) throw unavailable();
  };
  const nextInstallation = async () => {
    const id = await createInstallationId();
    if (!isInstallation(id)) throw unavailable();
    return id;
  };
  const setInstallation = async id => {
    await storage.setItem(INSTALLATION_KEY,id);
    if (await storage.getItem(INSTALLATION_KEY) !== id) throw unavailable();
  };
  const purgeLegacy = () => removeAndVerify(storage,LEGACY_TOKEN_KEY);
  const purgeStale = async () => {
    // An installation mismatch is not a migratable session, even if an old
    // AsyncStorage copy remains. Try both deletions independently.
    const results = await Promise.allSettled([deleteSecure(),purgeLegacy()]);
    if (results.some(x => x.status === 'rejected')) throw unavailable();
  };
  const writeVerified = async token => {
    if (!isToken(token) || token.length > 1700) throw unavailable();
    const installation = await nextInstallation();
    const encoded = JSON.stringify({v:2,installation,token});
    // The legacy token is NOT deleted until the vault write and exact readback
    // succeed and the non-secret installation marker is durably recorded.
    try {
      await secure.setItem(SECURE_TOKEN_KEY,encoded);
      if (await secure.getItem(SECURE_TOKEN_KEY) !== encoded) throw unavailable();
      await setInstallation(installation);
      await purgeLegacy();
    } catch {
      // Best effort rollback. If this also fails, a mismatched/absent marker
      // makes orphaned vaults unusable. When marker is already committed, a
      // later read must purge any legacy duplicate before it can restore.
      try { await deleteSecure(); } catch {}
      throw unavailable();
    }
  };
  return {
    isNative: true,
    invalidate: () => enqueue(async () => setInstallation(await nextInstallation())),
    read: () => enqueue(async () => {
      const marker = await storage.getItem(INSTALLATION_KEY);
      const raw = await secure.getItem(SECURE_TOKEN_KEY);
      const legacy = await storage.getItem(LEGACY_TOKEN_KEY);
      if (raw != null) {
        const env = parseEnvelope(raw);
        if (!env || marker !== env.installation) {
          await purgeStale();
          return null;
        }
        // Crash after secure commit but before old-token deletion. Do not
        // authenticate unless the obsolete copy is now demonstrably absent.
        if (legacy != null) await purgeLegacy();
        return {source:'native-secure',token:env.token,installation:env.installation};
      }
      if (marker != null) {
        // Marker with no vault is a completed logout, lost vault, interrupted
        // write or restore. Never fall back to a pre-migration plaintext JWT.
        if (legacy != null) await purgeLegacy();
        return null;
      }
      // Existing installation before this feature. Return candidate only;
      // AuthContext must verify it with /users/me before confirmRestored.
      return isToken(legacy) ? {source:'native-legacy',token:legacy} : null;
    }),
    confirmRestored: snapshot => enqueue(async () => {
      if (!isToken(snapshot?.token)) throw unavailable();
      const marker = await storage.getItem(INSTALLATION_KEY);
      const raw = await secure.getItem(SECURE_TOKEN_KEY);
      const legacy = await storage.getItem(LEGACY_TOKEN_KEY);
      if (snapshot.source === 'native-legacy') {
        // No stale restoration after a concurrent new login/logout.
        if (marker != null || raw != null || legacy !== snapshot.token) throw unavailable();
        await writeVerified(snapshot.token);
        return;
      }
      const env = parseEnvelope(raw);
      if (snapshot.source !== 'native-secure' || !env ||
          marker !== snapshot.installation || marker !== env.installation ||
          env.token !== snapshot.token) throw unavailable();
      if (legacy != null) await purgeLegacy();
    }),
    persistVerified: token => enqueue(() => writeVerified(token)),
    clear: () => enqueue(async () => {
      // Persist an installation change first. Even if deleting the old vault
      // then fails, the old item can't match at the next cold start.
      const results = [];
      try { await setInstallation(await nextInstallation()); results.push(true); }
      catch { results.push(false); }
      const deletions = await Promise.allSettled([deleteSecure(),purgeLegacy()]);
      if (!results[0] || deletions.some(x => x.status === 'rejected')) throw unavailable();
    }),
  };
}

module.exports = { LEGACY_TOKEN_KEY, INSTALLATION_KEY, SECURE_TOKEN_KEY,
  createWebSessionTokenStore,createNativeSessionTokenStore };
