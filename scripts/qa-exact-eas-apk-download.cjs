'use strict';
const cp=require('node:child_process'),fs=require('node:fs'),crypto=require('node:crypto');
const {Readable,Transform}=require('node:stream'),{pipeline}=require('node:stream/promises');
const EXPECTED={
 commit:'cd320402bdd52208a0525cf23fe91d169acfaee0',
 identitySHA256:'34e924c3b14382d60962e79e1553df04fb75254a0bc5debb4e04cd94ca7e2891',
 artifactSHA256:'c5c6cdf2593416aefae6e1e57229455de8de1abfc89fe8fd94738b6cc994d79a',
 size:126734444, project:'e2648096-d74c-4732-96e0-ce31af47e9f8',
 fingerprint:'648f7872fb303ff2ae5452ae603453e11b4a047d'
};
const fail=code=>{throw new Error(code);};
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
function select(rows){
 if(!Array.isArray(rows)||rows.length!==1)fail('METADATA_COUNT');
 const b=rows[0]||{}, up=x=>String(x||'').toUpperCase();
 if(sha(String(b.id||''))!==EXPECTED.identitySHA256||b.gitCommitHash!==EXPECTED.commit||
  up(b.status)!=='FINISHED'||up(b.platform)!=='ANDROID'||up(b.distribution)!=='INTERNAL'||
  b.buildProfile!=='production'||b.appIdentifier!=='com.bkentreprise.afroeat'||
  b.appVersion!=='1.0.0'||String(b.appBuildVersion)!=='12'||
  b.app?.id!==EXPECTED.project||b.app?.slug!=='afroeat'||b.app?.ownerAccount?.name!=='bk-entreprises-organization'||
  b.fingerprint?.hash!==EXPECTED.fingerprint)fail('METADATA_IDENTITY');
 const raw=b.artifacts?.applicationArchiveUrl||b.artifacts?.buildUrl;
 if(!raw)fail('NO_ARTIFACT');
 return validateURL(raw);
}
function validateURL(raw){
 let u;try{u=new URL(raw);}catch{fail('ARTIFACT_URL_FORMAT');}
 if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)fail('ARTIFACT_URL_FORMAT');
 const host=u.hostname.toLowerCase();
 if(!(host==='expo.dev'&&u.pathname.startsWith('/artifacts/eas/'))&&
    !(host==='api.expo.dev'||host==='storage.googleapis.com'||host.endsWith('.storage.googleapis.com')||
      host==='artifacts.eascdn.net'||host.endsWith('.eascdn.net')||host==='production-artifacts.expo.dev'))fail('ARTIFACT_HOST_DENIED');
 return u;
}
async function download(url,dest){
 let response,redirects=0;
 for(;;){
   try{response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(180000)});}
   catch{fail('ARTIFACT_NETWORK_DENIED');}
   if([301,302,303,307,308].includes(response.status)){
     if(++redirects>3)fail('REDIRECT_LIMIT');
     const link=response.headers.get('location');if(!link)fail('REDIRECT_INVALID');
     try{url=validateURL(new URL(link,url).href);}catch{fail('REDIRECT_HOST_DENIED');}
     continue;
   }
   break;
 }
 if(!response.ok)fail('HTTP_DENIED_'+response.status);
 if(!response.body)fail('EMPTY_BODY');
 const advertised=response.headers.get('content-length');if(advertised&&Number(advertised)!==EXPECTED.size)fail('ARTIFACT_SIZE_HEADER');
 let bytes=0;const hash=crypto.createHash('sha256');
 const limit=new Transform({transform(chunk,enc,cb){bytes+=chunk.length;if(bytes>EXPECTED.size){cb(new Error('ARTIFACT_SIZE'));return;}hash.update(chunk);cb(null,chunk);}});
 try{
   await pipeline(Readable.fromWeb(response.body),limit,fs.createWriteStream(dest,{flags:'wx',mode:0o600}));
   if(bytes!==EXPECTED.size||hash.digest('hex')!==EXPECTED.artifactSHA256)fail('ARTIFACT_HASH_OR_SIZE');
 }catch(error){try{fs.rmSync(dest,{force:true});}catch{};if(error?.message==='ARTIFACT_HASH_OR_SIZE'||error?.message==='ARTIFACT_SIZE')throw error;fail('ARTIFACT_TRANSFER_FAILED');}
}
async function main(){
 const target=process.argv[2];
 if(!target||!process.env.EXPO_TOKEN)fail('AUTH_TRANSPORT_UNAVAILABLE');
 if(fs.existsSync(target))fail('DESTINATION_EXISTS');
 // All EAS stdout and stderr stay in process memory, including UUID and signed URL.
 const args=['exec','--yes','--package','eas-cli@28.5.0','--','eas','build:list',
 '--platform','android','--status','finished','--distribution','internal','--build-profile','production',
 '--git-commit-hash',EXPECTED.commit,'--app-version','1.0.0','--app-build-version','12','--app-identifier','com.bkentreprise.afroeat',
 '--limit','2','--json','--non-interactive'];
 const result=cp.spawnSync('npm',args,{encoding:'utf8',maxBuffer:8*1024*1024,timeout:180000,stdio:['ignore','pipe','pipe']});
 if(result.error||result.status!==0)fail('EAS_METADATA_CLI_FAILED');
 let rows;try{rows=JSON.parse(result.stdout);}catch{fail('EAS_METADATA_JSON_INVALID');}
 const url=select(rows);
 console.log('PASS exact authenticated EAS metadata, build and fingerprint identity; URL/UUID not logged.');
 await download(url,target);
 console.log('PASS exact signed APK SHA256 and bytes downloaded through EAS authorized metadata.');
}
if(require.main===module)main().catch(e=>{const code=String(e?.message||'');console.error(/^[A-Z0-9_]+$/.test(code)?code:'EXACT_APK_DOWNLOAD_FAILED');process.exit(1);});
module.exports={select,validateURL,EXPECTED};
