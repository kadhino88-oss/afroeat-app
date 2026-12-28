'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {isConnectUrl,openConnectUrl}=require('../services/payoutNavigation.cjs');
test('hosted banking uses strict Connect only, web same tab and native system browser',async()=>{
 const url='https://connect.stripe.com/setup/fixture';
 assert.equal(isConnectUrl(url),true);
 for(const unsafe of ['https://connect.stripe.com.evil.invalid/a','https://connect.stripe.com@evil.invalid/a','https://checkout.stripe.com/a','javascript:alert(1)','http://connect.stripe.com/a','https://connect.stripe.com/\\evil.invalid','https://connect.stripe.com/','https://connect.stripe.com/a\n']) assert.equal(isConnectUrl(unsafe),false,unsafe);
 const calls=[],deps={navigate:x=>calls.push(['web',x]),openBrowser:x=>calls.push(['native',x])};
 await openConnectUrl(url,{web:true,...deps});
 await openConnectUrl(url,{web:false,...deps});
 await assert.rejects(openConnectUrl('https://evil.invalid',{web:true,...deps}));
 assert.deepEqual(calls,[['web',url],['native',url]]);
});
test('bank setup never collects raw IBAN, card or ID, and waits for confirmed status',()=>{
 const src=fs.readFileSync('app/account/payouts.js','utf8');
 assert.doesNotMatch(src,/<TextInput/);
 assert.match(src,/statusError \|\| !status/);
 assert.match(src,/status\?\.hasAccount === true/);
 assert.match(src,/payoutNavigation\.openConnectUrl/);
 assert.match(src,/globalThis\.location\.assign/);
 assert.match(src,/requestGeneration\.current/);
 for(const lang of ['fr','en','de','es','it','zh']){
  const labels=JSON.parse(fs.readFileSync('i18n/locales/'+lang+'.json','utf8')).payouts;
  for(const key of ['identityHelp','noSeparateAccount','secureNotice','countryLocked','actionError']) assert.ok(labels[key]);
 }
});
