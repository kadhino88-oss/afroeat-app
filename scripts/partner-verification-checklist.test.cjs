'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {getPartnerVerificationChecklist:check}=require('../services/partnerVerificationChecklist.cjs');
test('conditional document guidance differs by role and never authorizes an upload',()=>{
 assert.equal(check('admin'),null);assert.equal(check('client'),null);
 const driver=check('livreur'),restaurant=check('restaurant');
 assert.ok(driver.conditional.includes('verification.checklist.independent'));
 assert.ok(driver.conditional.includes('verification.checklist.vehicle'));
 assert.ok(!restaurant.conditional.includes('verification.checklist.independent'));
 assert.ok(restaurant.conditional.includes('verification.checklist.ownership'));
 const source=fs.readFileSync('app/account/verification.js','utf8');
 assert.match(source,/allKinds\.map\(\(kind\)/);
 assert.match(source,/const allKinds=\[\.\.\.required,/);
 assert.match(source,/onPress=\{\(\) => send\(kind\)\}/);
 assert.match(source,/checklist\.conditional\.map\(key/);
 assert.match(source,/router\.push\('\/account\/payouts'\)/);
 assert.doesNotMatch(source,/onPress=.*send\(key\)/);
});
test('all roles guidance present in six locales; no compulsory nationality filter',()=>{
 for(const l of ['fr','en','de','es','it','zh']){
  const config=JSON.parse(fs.readFileSync('i18n/locales/'+l+'.json','utf8')).verification;
  for(const key of ['inclusive','restaurant','driver','ownership','address','independent','vehicle','insurance','noUnsolicitedUpload','bank']) assert.ok(config.checklist[key]);
 }
});
