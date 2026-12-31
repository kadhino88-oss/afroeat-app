const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('saved-card status is fail-closed and only verified list or explicit relink permits setup', async()=>{
 const {getCardSetupStatus:g,canAddSavedCard:c,getCardSetupErrorKind:k}=await import('../services/cardSetupState.js');
 assert.equal(g({success:true,cards:[]}), 'available');assert.equal(g({success:true,cards:[],cardSetupStatus:'relink_required'}),'relink_required');
 for(const value of [undefined,null,{}, {success:false,cards:[]},{success:true,cards:[],cardSetupStatus:'unavailable'},{success:true,cards:[],cardSetupStatus:'future_unknown'}])assert.equal(g(value),'unavailable');
 for(const state of ['loading','unavailable',undefined])assert.equal(c(state),false);assert.equal(c('available'),true);assert.equal(c('relink_required'),true);
 assert.equal(k({code:'CARD_CUSTOMER_UNVERIFIED'}),'unavailable');assert.equal(k({data:{code:'CARD_CUSTOMER_RELINK_REQUIRED'}}),'relink_required');assert.equal(k({status:503}),'unavailable');assert.equal(k({status:502}),'other');
});
test('payment screen never claims a card is saved based on URL and disables setup if list failed',()=>{
 const src=fs.readFileSync('app/profile/payment.js','utf8');
 assert.match(src,/\[successMessage, setSuccessMessage\] = useState\(''\)/);
 assert.match(src,/params\?\.cardSetup === 'success' && !successMessage && !loadingCards/);
 assert.match(src,/!canAddSavedCard\(cardSetupStatus\)/);
 assert.match(src,/setCards\(\[\]\);\s*setDefaultPaymentMethod\(null\);\s*setCardSetupStatus\('unavailable'\)/);
});
