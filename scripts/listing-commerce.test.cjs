const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('No directory or demo can ever appear orderable, even with forged flags',async()=>{
 const {getListingCommerce:status,canOrderAtRestaurant:can}=await import('../services/marketplaceCommerce.js');
 const yes={isOpen:true,onlineOrderingEligible:true};
 for(const item of [{...yes,isPublicListing:true},{...yes,source:'openstreetmap'},{...yes,source:'public-directory'},{...yes,isDemo:true},{...yes,isDemoMenu:true}]){
  assert.equal(can('open',item),false);assert.equal(status('open',item).available,false);
 }
 assert.equal(status('open',yes,true).available,false);
});
test('Global availability, strict eligibility and opening hours all required',async()=>{
 const {getListingCommerce:st}=await import('../services/marketplaceCommerce.js');
 const yes={isOpen:true,onlineOrderingEligible:true};
 for(const status of ['not-yet','checking','unavailable',undefined]) assert.deepEqual(st(status,yes),{available:false,titleKey:'listingCommerce.referenceTitle',actionKey:'listingCommerce.referenceAction'});
 for(const item of [{isOpen:true},{onlineOrderingEligible:true},{...yes,isOpen:false},{...yes,isOpen:'true'},{...yes,onlineOrderingEligible:'true'}])assert.equal(st('open',item).available,false);
 assert.deepEqual(st('open',yes,false,false),{available:true,titleKey:'listingCommerce.partnerTitle',actionKey:'listingCommerce.orderAction'});
 assert.deepEqual(st('open',yes,false,true),{available:true,titleKey:'listingCommerce.testTitle',actionKey:'listingCommerce.testAction'});
});
test('An eligible partner stays identified when premises are closed or hours unknown',async()=>{
 const {getListingCommerce:st,canOrderAtRestaurant:can}=await import('../services/marketplaceCommerce.js');
 for(const hours of [false,null,undefined,'true']){
  const place={onlineOrderingEligible:true,isOpen:hours};
  assert.equal(can('open',place),false);
  assert.deepEqual(st('open',place,false,false),{available:false,titleKey:'listingCommerce.partnerTitle',actionKey:'listingCommerce.referenceAction'});
  assert.deepEqual(st('open',place,false,true),{available:false,titleKey:'listingCommerce.testTitle',actionKey:'listingCommerce.referenceAction'});
  assert.equal(st('not-yet',place,false,false).titleKey,'listingCommerce.referenceTitle');
 }
});
test('Dark, legible reference compartment appears on all list and detail surfaces; quotes and delivery claims remain gated',()=>{
 const band=read('components/ListingCommerceBand.js');
 assert.match(band,/#3A403D/);assert.match(band,/#FFFFFF/);
 const files=['app/(tabs)/explore.js','app/(tabs)/index.js','app/index.web.js','app/place/[id].js','app/restaurant/[id].js'];
 for(const f of files)assert.match(read(f),/<ListingCommerceBand/);
 assert.match(read(files[0]),/const deliveryTime = orderAvailable \?/);
 assert.match(read(files[0]),/restaurant\.onPremisesOpen/);
 assert.match(read(files[1]),/restaurant\.onPremisesOpen/);
 assert.match(read(files[2]),/place=\{place\} directory/);
 assert.match(read(files[3]),/status="unavailable" place=\{place\} directory/);
 assert.match(read(files[4]),/canPrepareRestaurantCart\(restaurant, item\)/);
});
test('All translations present, test mode separated; public requests have no token',()=>{
 for(const lang of ['fr','en','de','es','it','zh']){
  const labels=JSON.parse(read('i18n/locales/'+lang+'.json')).listingCommerce;
  assert.equal(Object.keys(labels).length,6);
  assert.notEqual(labels.partnerTitle,labels.referenceTitle);
  assert.notEqual(labels.testAction,labels.orderAction);
 }
 assert.match(read('hooks/use-marketplace-commerce.js'),/apiGet\(API_ENDPOINTS\.restaurants\.commerceStatus, null, /);
});
