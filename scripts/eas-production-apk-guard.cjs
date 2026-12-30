'use strict';
// EAS builder-side guard. Do not log secrets or environment values.
// This is specific to the dedicated production APK candidate.
function validate(env) {
  const requireValue = (condition, label) => { if (!condition) throw new Error('EAS PRODUCTION APK GUARD: ' + label); };
  requireValue(env.EAS_BUILD_PROFILE === 'production', 'wrong build profile');
  requireValue(env.EAS_BUILD_PLATFORM === 'android', 'wrong platform');
  requireValue(env.EXPO_PUBLIC_APP_ENV === 'production', 'wrong application environment');
  requireValue(env.EXPO_PUBLIC_API_URL === 'https://afroeat-api-staging.vercel.app/api', 'noncanonical production API');
  requireValue(env.EXPO_PUBLIC_ENABLE_APPLE_PAY === 'false' && env.EXPO_PUBLIC_ENABLE_GOOGLE_PAY === 'false', 'wallet settings mismatch');
  requireValue(/^pk_live_\S+$/.test(String(env.EXPO_PUBLIC_STRIPE_KEY || '')), 'live Stripe publishable key missing');
  requireValue(Boolean(String(env.ANDROID_GOOGLE_MAPS_API_KEY || env.Api_google_maps || env.API_GOOGLE_MAPS || '').trim()), 'Android Maps configuration missing');
  requireValue(/^[0-9a-f]{40}$/i.test(String(env.EAS_BUILD_GIT_COMMIT_HASH || '')), 'build source identity missing');
}
if (require.main === module) {
  try { validate(process.env); console.log('PASS exact EAS production environment, Android APK guard, wallet off, required keys present'); }
  catch (error) { console.error(error.message); process.exit(1); }
}
module.exports = { validate };
