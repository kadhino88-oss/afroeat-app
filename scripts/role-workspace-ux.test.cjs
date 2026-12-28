'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const roles=require('../services/roleWorkspace.cjs'),profile=require('../services/profileEditPolicy.cjs'),orders=require('../services/orderPresentation.cjs');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const auth=(role,accountStatus='approved')=>({isAuthenticated:true,user:{_id:'fixture',role,accountStatus}});
const destinations={client:'/explore',restaurant:'/restaurant/RestaurantDashboard',livreur:'/livraison',admin:'/admin'};
for(const [role,destination] of Object.entries(destinations)){
 test(role+' account and acquisition isolation',()=>{
  assert.equal(roles.workspaceRole(auth(role)),role);
  assert.equal(roles.dashboardPath(role,'approved'),destination);
  assert.equal(roles.accountRedirect(auth(role)),role==='client'?null:destination);
  assert.equal(roles.acquisitionRedirect(auth(role)),destination);
  assert.equal(roles.canShowPartnerAcquisition(auth(role)),false);
  const links=roles.linksForWorkspace(role);assert.ok(links.length>=3);
  for(const link of links){
    assert.ok(roles.isMobileRoot(role,link.href));
    if(role!=='client')assert.ok(!['home','cart','explore'].includes(link.key));
    if(role==='restaurant')assert.ok(link.href.startsWith('/restaurant/'));
    if(role==='livreur')assert.ok(link.href.startsWith('/livraison'));
    if(role==='admin')assert.ok(link.href.startsWith('/admin')||link.href==='/account/info');
  }
 });
}
test('guest only acquisition, unknown and missing authenticated identities fail closed',()=>{
 assert.equal(roles.canShowPartnerAcquisition({isAuthenticated:false}),true);
 assert.equal(roles.canShowPartnerAcquisition({loading:true}),false);
 for(const a of [{isAuthenticated:true},{isAuthenticated:true,user:{_id:'fixture',role:'bad'}}]){
  assert.equal(roles.workspaceRole(a),'invalid');assert.equal(roles.canShowPartnerAcquisition(a),false);
  assert.equal(roles.accountRedirect(a),'/auth/role');assert.equal(roles.linksForWorkspace('invalid').length,0);
 }
 assert.equal(roles.accountRedirect({},{guestAllowed:false}),'/auth/login?role=client');
 assert.equal(roles.dashboardPath('restaurant','pending'),'/auth/pending-approval');
 assert.equal(roles.dashboardPath('livreur','blocked'),'/auth/pending-approval');
});
test('actual role guards, guest-only CTAs, two shell placements and safe area',()=>{
 for(const f of ['app/(tabs)/_layout.js','app/profile/_layout.js','app/cart.js','app/checkout.js','app/favorites.js','app/order/[id].js'])assert.match(read(f),/roleWorkspace\.accountRedirect/);
 for(const f of ['app/restaurant/_layout.js','app/livraison/_layout.js','app/admin/_layout.js'])assert.match(read(f),/roleWorkspace\.workspaceRole/);
 for(const f of ['app/index.web.js','app/place/[id].js'])assert.match(read(f),/canShowPartnerAcquisition/);
 for(const f of ['app/partner-apply.js','app/courier-apply.js'])assert.match(read(f),/acquisitionRedirect/);
 assert.match(read('components/WebNavBar.web.js'),/placement !== 'bottom'/);
 assert.match(read('components/WebNavBar.web.js'),/isMobileRoot/);
 assert.match(read('app/+html.js'),/viewport-fit=cover/);
 assert.match(read('app/+html.js'),/safe-area-inset-bottom/);
});
test('profile patch accepts only altered allowed fields; never email/role/address',()=>{
 const u={name:'Fixture Person',phone:'+41221112233',profileImage:'',avatar:'legacy'};
 assert.equal(profile.avatarUri(u),'');assert.deepEqual(profile.buildProfileChanges(u,{name:u.name,phone:u.phone,email:'other',role:'admin',address:'anything'}),{});
 assert.deepEqual(profile.buildProfileChanges(u,{name:' Updated ',phone:'+41 22 333 44 55'}),{name:'Updated',phone:'+41223334455'});
 assert.throws(()=>profile.buildProfileChanges(u,{name:'X',phone:u.phone}),{code:'NAME_INVALID'});
 assert.throws(()=>profile.canonicalPhone('123x'),{code:'PHONE_INVALID'});
 assert.equal(profile.makeJpegDataUrl('AAAB'),null);assert.equal(profile.makeJpegDataUrl('/9j/'+('A'.repeat(4*100000))),null);
 assert.equal(profile.memberSince({createdAt:'invalid'},'fr'),'');assert.equal(profile.memberSince({},'fr'),'');
 assert.match(read('app/profile/info.js'),/updateMyProfile/);assert.doesNotMatch(read('app/profile/info.js'),/apiUpload|uploads\/image/);
});
test('historic facts stay real and unavailable fields not invented',()=>{
 assert.equal(orders.currencyOf({currency:'EUR'}),'EUR');assert.equal(orders.currencyOf({financials:{currency:'CHF'}}),'CHF');assert.equal(orders.currencyOf({}),'');
 assert.match(orders.priceText(19,'EUR','fr'),/€/);assert.doesNotMatch(orders.priceText(19,'','fr'),/€|CHF/);assert.equal(orders.priceText(null,'EUR'),'—');
 assert.equal(orders.totalOf({items:[{price:12}]}),null);assert.equal(orders.totalOf({totalPrice:0}),0);
 assert.equal(orders.historicalAddress({deliveryAddress:{street:'Rue Test',city:'Fixture'}}),'Rue Test, Fixture');
 assert.equal(orders.historicalAddress({}), '');assert.equal(orders.isUnpaid('pending'),true);assert.equal(orders.isUnpaid(undefined),false);
});
