'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {requestedKinds,allowedExtraKinds,statusOptions,EXTRA_KINDS}=require('../services/extraVerificationPolicy.cjs');
test('only active server-requested kinds are uploadable, flag fail closed',()=>{
 const now=Date.now(),future=new Date(now+3000),expired=new Date(now-1);
 const requests=[{kind:'address_proof',expiresAt:future},{kind:'driving_licence',expiresAt:expired},{kind:'iban',expiresAt:future},{kind:'address_proof',expiresAt:future}];
 assert.deepEqual(requestedKinds({extraRequests:requests},now),[]);
 assert.deepEqual(requestedKinds({extraRequestsEnabled:true,extraRequests:requests},now),['address_proof']);
 assert.deepEqual(requestedKinds({extraRequestsEnabled:true,extraRequests:{}},now),[]);
 assert.ok(!allowedExtraKinds('livreur','employee').includes('independent_registration'));
 assert.ok(allowedExtraKinds('livreur','independent').includes('independent_registration'));
 assert.deepEqual(statusOptions('restaurant'),['business']);assert.deepEqual(statusOptions('admin'),[]);
});
test('admin request is an explicit role-country-status-kind confirmation, not free-file upload',()=>{
 const admin=fs.readFileSync('components/ExtraVerificationRequest.js','utf8');
 assert.match(admin,/accessibilityState=\{\{selected,checked:selected,disabled:busy\}\}/);
 assert.match(fs.readFileSync('app/account/payouts.js','utf8'),/checked: selected/);
 assert.match(admin,/confirm:true/);assert.match(admin,/canSubmit=confirmed/);assert.match(admin,/lock\.current/);
 assert.match(admin,/policies\.allowedExtraKinds/);assert.doesNotMatch(admin,/<TextInput/);
 const screen=fs.readFileSync('app/account/verification.js','utf8');
 assert.match(screen,/!required.includes\(kind\) && !activeExtra.includes\(kind\)/);
 assert.match(screen,/const canUpload=!extra\|\|activeExtra.includes\(kind\)/);
 assert.match(screen,/checklist.conditional.map/);
 const app=fs.readFileSync('app/admin/verification.js','utf8');
 assert.match(app,/extraRequestsEnabled && item.user\?\.id/);
 const bff=fs.readFileSync('server/webSessionGateway.cjs','utf8');
 assert.match(bff,/\['\/admin\/verification\/requests'.*add\('POST',path,'admin'\)/s);
 for(const l of ['fr','en','de','es','it','zh']){
  const labels=JSON.parse(fs.readFileSync('i18n/locales/'+l+'.json','utf8')).verification;
  for(const kind of EXTRA_KINDS)assert.ok(labels.kind[kind]&&labels.kindHelp[kind]);
  assert.ok(labels.extra.confirm&&labels.extra.notRequested);
 }
});
test('admin list and version-bound revoke explicitly confirmed, via admin-only BFF routes',()=>{
 const admin=fs.readFileSync('components/ExtraVerificationRequest.js','utf8');
 assert.match(admin,/listExtraVerificationRequests\(user.id,token\)/);
 assert.match(admin,/revokeSelection!==item.requestVersion/);
 assert.match(admin,/revokeExtraVerificationRequest\(\{userId:user.id,kind:item.kind,requestVersion:item.requestVersion,confirm:true\}/);
 assert.match(admin,/setRevokeSelection\(item.requestVersion\)/);
 assert.match(admin,/t\('verification.extra.revokeNotice'\)/);
 const bff=fs.readFileSync('server/webSessionGateway.cjs','utf8');
 assert.match(bff,/'\/admin\/verification\/requests\/'\+ID/);
 assert.match(bff,/'\/admin\/verification\/requests\/revoke'/);
 for(const l of ['fr','en','de','es','it','zh']){
  const extra=JSON.parse(fs.readFileSync('i18n/locales/'+l+'.json','utf8')).verification.extra;
  for(const k of ['activeTitle','revokeNotice','confirmRevoke','revoked','revokeError'])assert.ok(extra[k]);
 }
});
