'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('la commande publique exige un booléen true explicite et un restaurant ouvert', async () => {
  const { readMarketplaceCommerceStatus: read, canOrderAtRestaurant: can } = await import('../services/marketplaceCommerce.js');
  const open = { isOpen: true };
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

test('fiche : lecture indépendante du statut et mêmes conditions pour frais et ajout', () => {
  const source = fs.readFileSync('app/restaurant/[id].js', 'utf8');
  assert.match(source, /apiGet\(API_ENDPOINTS.restaurants.commerceStatus\)/);
  assert.match(source, /setCommerceStatus\('unavailable'\)/);
  assert.match(source, /commerceStatus !== 'open'\) return;/);
  assert.match(source, /\{canOrderHere && <Pressable[\s\S]*?addItemToCart/);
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
