const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {validate: remote}=require('./eas-production-apk-guard.cjs');
const {validate: resolved,validatePublic,validatePrivateEnv}=require('./check-eas-prod-apk-config.cjs');
const env={EAS_BUILD_PROFILE:'production',EAS_BUILD_PLATFORM:'android',EXPO_PUBLIC_APP_ENV:'production',EXPO_PUBLIC_API_URL:'https://afroeat-api-staging.vercel.app/api',EXPO_PUBLIC_ENABLE_APPLE_PAY:'false',EXPO_PUBLIC_ENABLE_GOOGLE_PAY:'false',EXPO_PUBLIC_STRIPE_KEY:'pk_live_synthetic_test',Api_google_maps:'synthetic_map_marker',EAS_BUILD_GIT_COMMIT_HASH:'a'.repeat(40)};
test('worker accepts exact synthetic prod guard',()=>assert.doesNotThrow(()=>remote(env)));
for(const [key,value] of [
 ['EAS_BUILD_PROFILE','preview'],['EAS_BUILD_PLATFORM','ios'],['EXPO_PUBLIC_APP_ENV','preview'],
 ['EXPO_PUBLIC_API_URL','https://afroeat-api.vercel.app/api'],['EXPO_PUBLIC_API_URL','https://afroeat-api-test.vercel.app/api'],
 ['EXPO_PUBLIC_API_URL','https://afroeat-api-staging.vercel.app:8443/api'],['EXPO_PUBLIC_ENABLE_GOOGLE_PAY','true'],
 ['EXPO_PUBLIC_STRIPE_KEY','pk_test_synthetic'],['Api_google_maps',''],['EAS_BUILD_GIT_COMMIT_HASH','']
]) test('worker rejects '+key+' '+(value?'wrong':'missing'),()=>assert.throws(()=>remote({...env,[key]:value}),/GUARD/));
const root=path.join(__dirname,'..');
const e=JSON.parse(fs.readFileSync(path.join(root,'eas.json'),'utf8'));
const b={...e.build.production,...e.build.production.android};
const config={buildProfile:b,appConfig:{android:{package:'com.bkentreprise.afroeat',config:{googleMaps:{apiKey:'synthetic'}}},extra:{eas:{projectId:'e2648096-d74c-4732-96e0-ce31af47e9f8'}}}};
test('resolved candidate is internal distribution, APK, remote signer',()=>assert.doesNotThrow(()=>resolved(config)));
test('resolved alternate API rejected',()=>assert.throws(()=>resolved({...config,buildProfile:{...b,env:{...b.env,EXPO_PUBLIC_API_URL:'https://afroeat-api.vercel.app/api'}}}),/GUARD/));
test('resolved AAB rejected',()=>assert.throws(()=>resolved({...config,buildProfile:{...b,android:{...b.android,buildType:'app-bundle'}}}),/GUARD/));
test('resolved map missing rejected',()=>assert.throws(()=>resolved({...config,appConfig:{...config.appConfig,android:{package:'com.bkentreprise.afroeat'}}}),/GUARD/));
test('no automatic submission, remote credentials frozen, branch isolated',()=>{
 const wf=fs.readFileSync(path.join(root,'.github/workflows/eas-build.yml'),'utf8');
 assert.doesNotMatch(wf,/--auto-submit/);assert.match(wf,/--freeze-credentials/);
 assert.match(wf,/workflow_dispatch/);assert.match(wf,/!inputs.submit/);
 assert.match(wf,/recette\/android-prod-apk-b24d3c47-20261229/);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8')).git.deploymentEnabled['recette/android-prod-apk-b24d3c47-20261229'],false);
});

test('official public shape omits Maps but still checks package/profile; private guard still rejects absent Maps',()=>{
 const publicOnly={buildProfile:b,appConfig:{...config.appConfig,android:{package:'com.bkentreprise.afroeat'}}};
 assert.doesNotThrow(()=>validatePublic(publicOnly));
 assert.throws(()=>resolved(publicOnly),/MAPS_MISSING/);
 assert.throws(()=>validatePublic({...publicOnly,appConfig:{...publicOnly.appConfig,android:{package:'wrong.app'}}}),/PROJECT_PACKAGE_IDENTITY/);
});
test('actual Expo private config resolves Maps with synthetic production env, rejects missing keys',()=>{
 const names=['EXPO_PUBLIC_STRIPE_KEY','ANDROID_GOOGLE_MAPS_API_KEY','Api_google_maps','API_GOOGLE_MAPS','EAS_BUILD_PROFILE','EAS_BUILD_PLATFORM',...Object.keys(b.env)];
 const saved=Object.fromEntries(names.map(k=>[k,process.env[k]]));
 try {
  for(const name of names) delete process.env[name];
  process.env.EXPO_PUBLIC_STRIPE_KEY='pk_live_synthetic';
  assert.throws(()=>validatePrivateEnv(root),/MAPS_ENV_MISSING/);
  process.env.Api_google_maps='synthetic_map_marker';
  assert.doesNotThrow(()=>validatePrivateEnv(root));
  delete process.env.EXPO_PUBLIC_STRIPE_KEY;
  assert.throws(()=>validatePrivateEnv(root),/STRIPE_PUBLISHABLE_MISSING/);
 } finally { for(const name of names) if(saved[name]===undefined)delete process.env[name];else process.env[name]=saved[name]; }
});
