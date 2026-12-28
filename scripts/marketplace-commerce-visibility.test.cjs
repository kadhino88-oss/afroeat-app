'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('la commande publique exige un booléen true explicite et un restaurant ouvert', async () => {
  const { readMarketplaceCommerceStatus: read, canOrderAtRestaurant: can } = await import('../services/marketplaceCommerce.js');
  const open = { isOpen: true, onlineOrderingEligible: true };
  assert.equal(can(read({ marketplaceCommerceEnabled: true }), open), true);
  assert.equal(can(read({ marketplaceCommerceEnabled: true }), { isOpen: false }), false);
  assert.equal(read({ marketplaceCommerceEnabled: false }), 'not-yet');
  assert.equal(can(read({ marketplaceCommerceEnabled: false }), open), false);
  for (const invalid of [null, undefined, {}, { marketplaceCommerceEnabled: 'true' }, { marketplaceCommerceEnabled: 1 }]) {
    assert.equal(read(invalid), 'unavailable');
    assert.equal(can(read(invalid), open), false);
  }
  assert.equal(can('checking', open), false);
});

test('fiche : panier local distinct du verrou de commande et des frais', () => {
  const source = fs.readFileSync('app/restaurant/[id].js', 'utf8');
  assert.match(source, /restaurantCommerceStatusEndpoint\(API_ENDPOINTS.restaurants.commerceStatus, id\)/);
  assert.match(source, /setCommerceStatus\('unavailable'\)/);
  assert.match(source, /!canUseConsumerCart \|\| item\?\.cartSourceVerified !== true \|\| !canPrepareRestaurantCart\(restaurant, item\)/);
  assert.match(source, /cartSourceVerified: canPrepareRestaurantCart\(restaurant, item\)/);
  assert.match(source, /\{canUseConsumerCart && item.cartSourceVerified === true && canPrepareRestaurantCart\(restaurant, item\) && <Pressable[\s\S]*?addItemToCart/);
  assert.match(source, /\{canOrderHere \? \([\s\S]*?restaurant.deliveryFee/);
  assert.match(source, /restaurant.isOpen \? 'restaurant.onPremisesOpen' : 'restaurant.onPremisesClosed'/);
});

test('only explicitly designated preview builds can use sandbox ordering; public remains locked', async () => {
  const { readMarketplaceCommerceStatus: read, isTestCommerceBuild } = await import('../services/marketplaceCommerce.js');
  const exact = {appEnv:'preview',apiUrl:'https://afroeat-api-test.vercel.app/api',origin:'https://afroeat-app-test.vercel.app'};
  const sandbox={marketplaceCommerceEnabled:false,marketplaceTestCommerceEnabled:true};
  assert.equal(isTestCommerceBuild(exact),true);
  assert.equal(read(sandbox,exact),'open');
  assert.equal(read(sandbox,{...exact,origin:undefined}),'open');
  assert.equal(read(sandbox,{...exact,origin:'https://afroeat-app.vercel.app'}),'unavailable');
  assert.equal(read(sandbox,{...exact,origin:'https://another.vercel.app'}),'unavailable');
  assert.equal(read(sandbox,{...exact,appEnv:'production'}),'not-yet');
  assert.equal(read(sandbox,{...exact,apiUrl:'https://afroeat-api-staging.vercel.app/api'}),'not-yet');
  assert.equal(read({...sandbox,marketplaceCommerceEnabled:true},exact),'unavailable');
  assert.equal(read({...sandbox,marketplaceTestCommerceEnabled:false},exact),'not-yet');
  assert.equal(read({...sandbox,marketplaceTestCommerceEnabled:'true'},exact),'unavailable');
  assert.equal(read({marketplaceCommerceEnabled:true},{appEnv:'production'}),'open');
});

test('missing/false per-merchant authorization fails closed, even with global commerce open', async () => {
 const {canOrderAtRestaurant,restaurantCommerceStatusEndpoint}=await import('../services/marketplaceCommerce.js');
 assert.equal(canOrderAtRestaurant('open',{isOpen:true}),false);
 assert.equal(canOrderAtRestaurant('open',{isOpen:true,onlineOrderingEligible:false}),false);
 assert.equal(canOrderAtRestaurant('open',{isOpen:true,onlineOrderingEligible:true}),true);
 assert.equal(restaurantCommerceStatusEndpoint('/restaurants/commerce-status','6afd85d73dfb3ecddcef3bf8'),'/restaurants/commerce-status?restaurantId=6afd85d73dfb3ecddcef3bf8');
 assert.equal(restaurantCommerceStatusEndpoint('/restaurants/commerce-status','osm-n123'),null);
 assert.equal(restaurantCommerceStatusEndpoint('/restaurants/commerce-status',null),null);
});

test('a closed marketplace permits only a verified real restaurant catalog draft', async () => {
  const { canPrepareRestaurantCart: canDraft, canOrderAtRestaurant: canOrder } = await import('../services/marketplaceCommerce.js');
  const restaurant = {_id:'6afd85d73dfb3ecddcef3bf8',isActive:true,businessType:'restaurant',isOpen:true,onlineOrderingEligible:false};
  const item = {_id:'6afc7762a255f5f626a5f4f7',restaurant:restaurant._id,available:true,price:7};
  assert.equal(canDraft(restaurant,item),true);
  assert.equal(canDraft(restaurant,{...item,restaurantId:restaurant._id}),true);
  assert.equal(canDraft(restaurant,{...item,restaurant:{_id:restaurant._id}}),true);
  assert.equal(canOrder('not-yet',restaurant),false);
  assert.equal(canOrder('open',restaurant),false);
  for(const bad of [{...restaurant,isActive:false},{...restaurant,isActive:undefined},{...restaurant,businessType:'grocery'},{...restaurant,_id:'osm-123'},{...restaurant,isDemo:true},{...restaurant,isPublicListing:true}]) assert.equal(canDraft(bad,item),false);
  for(const bad of [{...item,restaurant:'aaaaaaaaaaaaaaaaaaaaaaaa'},{...item,restaurant:undefined},{...item,_id:'generated-0'},{...item,available:false},{...item,available:undefined},{...item,price:0},{...item,price:NaN},{...item,price:'7'},{...item,isDemo:true},{...item,isDemoMenu:true}]) assert.equal(canDraft(restaurant,bad),false);
  assert.equal(canDraft(null,item),false); assert.equal(canDraft(restaurant,null),false);
});

test('catalogue draft is limited to consumer roles, original server provenance and no checkout mutation', () => {
  const source = fs.readFileSync('app/restaurant/[id].js','utf8');
  assert.match(source,/canUseConsumerCart = auth.loading !== true && roleWorkspace.isConsumer\(roleWorkspace.workspaceRole\(auth\)\)/);
  assert.match(source,/cartSourceVerified: canPrepareRestaurantCart\(restaurant, item\)/);
  const role=require('../services/roleWorkspace.cjs');
  assert.equal(role.isConsumer('guest'),true); assert.equal(role.isConsumer('client'),true);
  for(const r of ['admin','restaurant','livreur','invalid']) assert.equal(role.isConsumer(r),false);
  const start=source.indexOf('const handleAddToCart'),end=source.indexOf('DERIVED',start);
  const handler=source.slice(start,end);
  assert.match(handler,/Promise.resolve\(addToCart\(cartItem\)\)/);
  assert.doesNotMatch(handler,/apiPost|apiPut|fetch\(|checkout|payments|createOrder/);
  assert.match(source,/restaurant.cartDraftNotice/);
  const cart=fs.readFileSync('app/cart.js','utf8'),checkout=fs.readFileSync('app/checkout.js','utf8');
  assert.match(cart,/canStartCheckout = commerceStatus === 'open'/);
  assert.match(cart,/if \(!canStartCheckout \|\| safeCartItems.length === 0\)/);
  assert.match(checkout,/orderingOpen = commerceStatus === 'open'/);
});
