'use strict';

// Queue all reads and writes against the same in-memory basket; writing with
// an unknown initial basket would overwrite a potentially valid saved one.
function createCartStorageCoordinator({storage, key, normalize, onItems, onError = () => {}}) {
  let current = [];
  let hydrated = false;
  let dirty = false;
  let pending = Promise.resolve();

  const enqueue = (operation) => {
    const result = pending.then(operation);
    pending = result.catch(() => {});
    return result;
  };

  const persist = async () => {
    try {
      if (current.length) await storage.setItem(key, JSON.stringify(current));
      else await storage.removeItem(key);
      dirty = false;
    } catch {
      dirty = true;
      onError('write');
    }
  };

  const hydrateNow = async () => {
    // Our newer in-memory changes take precedence over an older disk copy.
    if (dirty) {
      await persist();
      return true;
    }

    let raw;
    try {
      raw = await storage.getItem(key);
    } catch {
      onError('read');
      return false;
    }

    let decoded = [];
    if (raw !== null && raw !== undefined && raw !== '') {
      try {
        decoded = JSON.parse(raw);
      } catch {
        // Leave the damaged data intact until the user next changes the cart.
        onError('invalid');
        if (hydrated) return false;
      }
    }
    current = normalize(decoded);
    hydrated = true;
    onItems(current);
    return true;
  };

  return {
    hydrate: () => enqueue(hydrateNow),
    update: (updater) => enqueue(async () => {
      if (!hydrated && !(await hydrateNow())) {
        throw Object.assign(
          new Error('Le panier enregistré est temporairement inaccessible. Réessaie pour le retrouver.'),
          { code: 'CART_STORAGE_UNAVAILABLE' }
        );
      }
      current = normalize(updater(current));
      onItems(current);
      await persist();
      return current;
    }),
  };
}

module.exports = {createCartStorageCoordinator};
