'use strict';
// Values are never emitted: public config strips android.config by design.
// Validate public profile separately and then resolve private config in memory.
function requireValue(condition,label) {
  if (!condition) throw new Error('EAS CONFIG GUARD: '+label);
}
function validatePublic(data) {
  const b=data?.buildProfile || {}, a=b.android || b, app=data?.appConfig || {};
  requireValue(b.environment==='production'&&b.distribution==='internal','PROFILE_ENV_DISTRIBUTION');
  requireValue(b.credentialsSource==='remote' && a.buildType==='apk' && String(a.gradleCommand||'').startsWith(':app:assembleRelease'),'REMOTE_SIGNER_APK');
  requireValue(b.env?.EXPO_PUBLIC_APP_ENV==='production'&&b.env?.EXPO_PUBLIC_API_URL==='https://afroeat-api-staging.vercel.app/api','CANONICAL_API');
  requireValue(b.env?.EXPO_PUBLIC_ENABLE_APPLE_PAY==='false'&&b.env?.EXPO_PUBLIC_ENABLE_GOOGLE_PAY==='false','WALLETS_DISABLED');
  requireValue(app.android?.package==='com.bkentreprise.afroeat'&&app.extra?.eas?.projectId==='e2648096-d74c-4732-96e0-ce31af47e9f8','PROJECT_PACKAGE_IDENTITY');
}
function validate(data) {
  validatePublic(data);
  requireValue(Boolean(String(data?.appConfig?.android?.config?.googleMaps?.apiKey||'').trim()),'MAPS_MISSING');
}
function validatePrivateEnv(root) {
  const raw=require('node:fs').readFileSync(require('node:path').join(root,'eas.json'),'utf8');
  const profile=JSON.parse(raw).build.production;
  const flat={...profile,...profile.android};
  Object.assign(process.env,profile.env,{EAS_BUILD_PROFILE:'production',EAS_BUILD_PLATFORM:'android'});
  requireValue(/^pk_live_\S+$/.test(String(process.env.EXPO_PUBLIC_STRIPE_KEY||'')),'STRIPE_PUBLISHABLE_MISSING');
  requireValue(Boolean(String(process.env.ANDROID_GOOGLE_MAPS_API_KEY||process.env.Api_google_maps||process.env.API_GOOGLE_MAPS||'').trim()),'MAPS_ENV_MISSING');
  let appConfig;
  try { ({exp:appConfig}=require('@expo/config').getConfig(root,{isPublicConfig:false})); }
  catch { throw new Error('EAS CONFIG GUARD: PRIVATE_RESOLVE_FAILED'); }
  validate({buildProfile:flat,appConfig});
}
if (require.main===module) {
  try {
    if(process.argv[2]==='--private-env') {
      validatePrivateEnv(require('node:path').join(__dirname,'..'));
      console.log('PASS private Expo production config, required publishable Stripe and Maps present');
    } else {
      let data;
      try { data=JSON.parse(require('node:fs').readFileSync(0,'utf8')); }
      catch { throw new Error('EAS CONFIG GUARD: PUBLIC_JSON_INVALID'); }
      validatePublic(data);
      console.log('PASS public EAS production APK configuration');
    }
  } catch(error) {
    const safe=/^EAS CONFIG GUARD: [A-Z_]+$/.test(error?.message||'')?error.message:'EAS CONFIG GUARD: UNEXPECTED_ERROR';
    if(process.argv[2]==='--private-env')console.log(safe+'; no build started.');
    else console.error(safe+'; no build started.');process.exit(1);
  }
}
module.exports={validate,validatePublic,validatePrivateEnv};
