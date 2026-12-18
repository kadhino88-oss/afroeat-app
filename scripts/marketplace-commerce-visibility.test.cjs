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
