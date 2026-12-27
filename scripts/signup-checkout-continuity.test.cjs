'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('guest checkout intent survives the login-to-registration journey',()=>{
 const login=fs.readFileSync('app/auth/login.js','utf8');
 const signup=fs.readFileSync('app/auth/register-client.js','utf8');
 assert.match(login,/router\.push\(resumeCheckout \? \{ pathname: route, params: \{ intent: 'checkout' \} \} : route\)/);
 assert.match(signup,/const resumeCheckout = params\?\.intent === 'checkout'/);
 assert.match(signup,/if \(resumeCheckout && hasCartItems\) \{\s*router\.replace\('\/checkout'\)/);
 assert.match(signup,/params: \{ role: 'client', \.\.\.\(resumeCheckout \? \{ intent: 'checkout' \}/);
});
test('canceling optional card setup calls the skip action and preserves a saved cart',()=>{
 const s=fs.readFileSync('app/auth/register-client.js','utf8');
 assert.match(s,/signupSkipButton'\),\s*style: 'cancel',\s*onPress: \(\) => router\.replace\(hasCartItems \? '\/cart' : '\/\(tabs\)\/explore'\)/);
 const alert=fs.readFileSync('services/webAlert.js','utf8');
 const start=alert.indexOf('export const showWebAlert');
 const end=alert.indexOf('\nif (Platform.OS',start);
 for(const accepted of [false,true]){
  let skip=0,add=0;
  const ctx={window:{confirm:()=>accepted,alert:()=>{}}};
  vm.createContext(ctx);
  vm.runInContext(alert.slice(start,end).replace('export const','const')+'\nthis.showWebAlert=showWebAlert;',ctx);
  ctx.showWebAlert('test','test',[{style:'cancel',onPress:()=>skip++},{onPress:()=>add++}]);
  assert.deepEqual([skip,add],accepted?[0,1]:[1,0]);
 }
});
