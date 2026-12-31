// Unsupported platform: never fall back to plaintext storage. Metro resolves
// the explicit .web.js and .native.js implementations on supported targets.
const unavailable = async () => { throw new Error('Stockage de session non pris en charge.'); };
export default {
  isNative: true,
  read: unavailable,
  confirmRestored: unavailable,
  persistVerified: unavailable,
  invalidate: unavailable,
  clear: unavailable,
};
