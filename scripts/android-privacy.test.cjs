'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const babel=require('@babel/core');
const ROOT=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
function compiled(file,req,extra=''){
 const src=read(file)+extra;
 const js=babel.transformSync(src,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 const mod={exports:{}};new Function('require','module','exports',js)(req,mod,mod.exports);return mod.exports;
}
test('privacy config blocks unused overlays/NFC/storage; foreground location and notifications preserved',()=>{
 const config=JSON.parse(read('app.json')).expo;
 assert.equal(config.android.allowBackup,false);
 assert.deepEqual(config.android.permissions,['android.permission.ACCESS_COARSE_LOCATION','android.permission.ACCESS_FINE_LOCATION']);
 for(const p of ['SYSTEM_ALERT_WINDOW','NFC','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE'])assert.ok(config.android.blockedPermissions.includes('android.permission.'+p));
 const picker=config.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-image-picker')[1];
 assert.equal(picker.cameraPermission,false);assert.equal(picker.microphonePermission,false);
 const location=config.plugins.find(p=>Array.isArray(p)&&p[0]==='expo-location')[1];
 assert.equal(location.isAndroidBackgroundLocationEnabled,false);
 assert.equal(location.isAndroidForegroundServiceEnabled,false);
 assert.ok(config.plugins.some(p=>Array.isArray(p)&&p[0]==='expo-notifications'));
 assert.ok(config.plugins.includes('./plugins/withAndroidPrivateBackup'));
});
test('actual dynamic config chooses custom backup plus SecureStore without generated-rule collision',()=>{
 const saved=process.env.EXPO_PUBLIC_API_URL, savedProfile=process.env.EAS_BUILD_PROFILE;
 try{
  process.env.EXPO_PUBLIC_API_URL='https://afroeat-api-test.vercel.app/api';delete process.env.EAS_BUILD_PROFILE;
  const config=JSON.parse(read('app.json')).expo, output=require('../app.config.js')({config});
  assert.ok(output.plugins.includes('./plugins/withAndroidPrivateBackup'));
  assert.deepEqual(output.plugins.filter(p=>Array.isArray(p)&&p[0]==='expo-secure-store'),
   [['expo-secure-store',{configureAndroidBackup:false,faceIDPermission:false}]]);
  assert.equal(output.android.allowBackup,false);
 }finally{if(saved===undefined)delete process.env.EXPO_PUBLIC_API_URL;else process.env.EXPO_PUBLIC_API_URL=saved;
 if(savedProfile===undefined)delete process.env.EAS_BUILD_PROFILE;else process.env.EAS_BUILD_PROFILE=savedProfile;}
});
test('actual private backup plugin produces all-domain exclusion and explicit SecureStore in all three modes',async t=>{
 let manifestMod, dangerousMod;
 const temp=await fsp.mkdtemp(path.join(os.tmpdir(),'afroeat-privacy-fixture-'));
 t.after(()=>fsp.rm(temp,{recursive:true,force:true}));
 const mod={exports:{}};
 const fakeApp={$:{'android:allowBackup':'true'}};
 const req=name=>({'@expo/config-plugins':{
   AndroidConfig:{Manifest:{getMainApplicationOrThrow:()=>fakeApp}},
   withAndroidManifest:(config,cb)=>{manifestMod=cb;return config;},
   withDangerousMod:(config,[platform,cb])=>{assert.equal(platform,'android');dangerousMod=cb;return config;}
  },'node:fs/promises':fsp,'node:path':path})[name];
 new Function('require','module','exports',read('plugins/withAndroidPrivateBackup.js'))(req,mod,mod.exports);
 mod.exports({});manifestMod({modResults:{}});
 assert.deepEqual(fakeApp.$,{'android:allowBackup':'false','android:fullBackupContent':'@xml/afroeat_backup_rules','android:dataExtractionRules':'@xml/afroeat_data_extraction_rules'});
 await dangerousMod({modRequest:{platformProjectRoot:temp}});
 const directory=path.join(temp,'app/src/main/res/xml');
 const old=await fsp.readFile(path.join(directory,'afroeat_backup_rules.xml'),'utf8');
 const modern=await fsp.readFile(path.join(directory,'afroeat_data_extraction_rules.xml'),'utf8');
 const domains=['root','file','database','sharedpref','external','device_root','device_file','device_database','device_sharedpref'];
 for(const section of [old,modern.match(/<cloud-backup>([\s\S]*?)<\/cloud-backup>/)[1],modern.match(/<device-transfer>([\s\S]*?)<\/device-transfer>/)[1]]){
  for(const d of domains)assert.ok(section.includes('<exclude domain="'+d+'" path="." />'));
  assert.ok(section.includes('<exclude domain="sharedpref" path="SecureStore" />'));
  assert.equal((section.match(/<exclude /g)||[]).length,10);
  assert.doesNotMatch(section,/<include /);
 }
});
function pickerFixture(platform,{granted=true,canceled=false}={}){
 const calls=[];
 const picker={MediaTypeOptions:{Images:'images'},requestMediaLibraryPermissionsAsync:async()=>{calls.push(['permission']);return {granted,status:granted?'granted':'denied'};},
 launchImageLibraryAsync:async options=>{calls.push(['picker',options]);return {canceled,assets:canceled?[]:[{uri:'file:///fixture.jpg',type:'image',mimeType:'image/jpeg'}]};}};
 const apiPost=async(endpoint,payload,token)=>{calls.push(['upload',endpoint,payload,token]);return {url:'https://fixture.invalid/image.jpg',document:{id:'fixture-document'}};};
 const req=name=>({'expo-image-picker':picker,'expo-image-manipulator':{SaveFormat:{JPEG:'jpeg'},manipulateAsync:async uri=>{calls.push(['compress',uri]);return {base64:'AAAB'};}},
  'react-native':{Platform:{OS:platform}},'./apiClient':{apiPost},'../constants/api':{API_ENDPOINTS:{images:{upload:'/images'},verification:{documents:'/verification/documents'}}}})[name];
 return {calls,req,picker};
}
for(const service of [
 {file:'services/imageUploadService.js',run:m=>m.pickAndUploadImage('fixture-token'),endpoint:'/images',success:'https://fixture.invalid/image.jpg'},
 {file:'services/verificationService.js',run:m=>m.pickAndUploadDocument('fixture-token','identity',true),endpoint:'/verification/documents',success:{id:'fixture-document'}}
]){
 test(service.file+' Android picker opens without broad media permission and sends only selected image',async()=>{
  const f=pickerFixture('android');assert.deepEqual(await service.run(compiled(service.file,f.req)),service.success);
  assert.deepEqual(f.calls.map(c=>c[0]),['picker','compress','upload']);
  assert.equal(f.calls[2][1],service.endpoint);
  assert.equal(f.calls[2][2].dataUrl,'data:image/jpeg;base64,AAAB');
 });
 test(service.file+' Android cancellation has no upload',async()=>{
  const f=pickerFixture('android',{canceled:true});assert.equal(await service.run(compiled(service.file,f.req)),null);
  assert.deepEqual(f.calls.map(c=>c[0]),['picker']);
 });
 test(service.file+' iOS denied permission still refuses before picker; Web unchanged',async()=>{
  const f=pickerFixture('ios',{granted:false});await assert.rejects(service.run(compiled(service.file,f.req)),{code:'PERMISSION'});
  assert.deepEqual(f.calls.map(c=>c[0]),['permission']);
  const w=pickerFixture('web',{canceled:true});assert.equal(await service.run(compiled(service.file,w.req)),null);
  assert.deepEqual(w.calls.map(c=>c[0]),['picker']);
 });
}
function avatarFixture(platform,opts={}){
 const f=pickerFixture(platform,opts);
 const req=n=>n==='./profileEditPolicy.cjs'?require('../services/profileEditPolicy.cjs'):f.req(n);
 return {pick:compiled('services/profileAvatarService.js',req).pickPrivateAvatar,calls:f.calls};
}
test('actual avatar Android gallery avoids broad permission and cancellation does not upload',async()=>{
 const f=avatarFixture('android',{canceled:true});assert.equal(await f.pick(),null);assert.deepEqual(f.calls.map(c=>c[0]),['picker']);
});
test('actual avatar iOS denial and Web selection avoid unnecessary permission',async()=>{
 const f=avatarFixture('ios',{granted:false});await assert.rejects(f.pick(),{code:'PERMISSION'});assert.deepEqual(f.calls.map(c=>c[0]),['permission']);
 const w=avatarFixture('web',{canceled:true});assert.equal(await w.pick(),null);assert.deepEqual(w.calls.map(c=>c[0]),['picker']);
});
