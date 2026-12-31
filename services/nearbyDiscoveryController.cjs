'use strict';

// A single in-memory, generation-locked lookup controller. Location is requested
// only by the explicit CTA; choosing another radius reuses the current fix.
function createNearbyDiscoveryController({ getPosition, loadPlaces, onState, now = Date.now, maxAgeMs = 300000 }) {
  let generation = 0;
  let position = null;
  let positionEpoch = 0;
  let positionRequest = null;
  const validPosition = () => position && now() - position.receivedAt <= maxAgeMs;
  const emit = (id, state) => { if (id === generation) onState(state); };
  function askPosition(force) {
    if (positionRequest) return positionRequest;
    if (!force && validPosition()) return Promise.resolve(position.coordinates);
    const epoch = positionEpoch;
    const pending = Promise.resolve().then(getPosition).then(coords => {
      if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) {
        throw new Error('POSITION_UNAVAILABLE');
      }
      const coordinates = { latitude: coords.latitude, longitude: coords.longitude };
      if (positionEpoch === epoch) position = { coordinates, receivedAt: now() };
      return coordinates;
    }).finally(() => { if (positionRequest === pending) positionRequest = null; });
    positionRequest = pending;
    return pending;
  }
  async function search(radius, { forcePosition = false } = {}) {
    const id = ++generation;
    emit(id, { status: 'loading', radius, places: [], partial: false });
    try {
      const coordinates = await askPosition(forcePosition);
      if (id !== generation) return;
      let result;
      try { result = await loadPlaces({ ...coordinates, radius }); }
      catch { emit(id, { status: 'error', reason: 'directory', radius, places: [], partial: false }); return; }
      if (id !== generation) return;
      emit(id, { status: 'ready', radius, places: Array.isArray(result?.places) ? result.places : [], partial: result?.partial === true });
    } catch (error) {
      emit(id, { status: 'error', reason: error?.code === 1 ? 'permission' : 'position', radius, places: [], partial: false });
    }
  }
  function selectRadius(radius) {
    if (validPosition() || positionRequest) return search(radius);
    const id = ++generation;
    emit(id, { status: 'idle', radius, places: [], partial: false });
    return Promise.resolve();
  }
  function invalidate() { generation++; positionEpoch++; position = null; positionRequest = null; }
  return { search, selectRadius, invalidate };
}
module.exports = { createNearbyDiscoveryController };
