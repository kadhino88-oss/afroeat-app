'use strict';
// Parse official eas config --json output in memory; print only pass/fail,
// never emit or store resolved configuration (may contain sensitive values).
function validate(data) {
  const b=data?.buildProfile || {}, a=b.android || b, app=data?.appConfig || {};
  const requireValue=(condition,label)=>{ if(!condition) throw new Error('EAS CONFIG GUARD: '+label); };
  requireValue(b.environment==='production'&&b.distribution==='internal','profile environment/distribution');
  requireValue(b.credentialsSource==='remote' && a.buildType==='apk' && String(a.gradleCommand||'').startsWith(':app:assembleRelease'),'remote signer/APK format');
  requireValue(b.env?.EXPO_PUBLIC_APP_ENV==='production'&&b.env?.EXPO_PUBLIC_API_URL==='https://afroeat-api-staging.vercel.app/api','canonical API');
  requireValue(b.env?.EXPO_PUBLIC_ENABLE_APPLE_PAY==='false'&&b.env?.EXPO_PUBLIC_ENABLE_GOOGLE_PAY==='false','wallets disabled');
  requireValue(app.android?.package==='com.bkentreprise.afroeat'&&app.extra?.eas?.projectId==='e2648096-d74c-4732-96e0-ce31af47e9f8','project/package identity');
  requireValue(Boolean(String(app.android?.config?.googleMaps?.apiKey||'').trim()),'resolved Maps config missing');
}
if (require.main===module) {
  try { validate(JSON.parse(require('node:fs').readFileSync(0,'utf8'))); console.log('PASS resolved EAS production APK configuration'); }
  catch { console.error('EAS resolved-config preflight rejected; no build started.'); process.exit(1); }
}
module.exports={validate};
