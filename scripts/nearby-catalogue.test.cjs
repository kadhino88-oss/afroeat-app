'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { mergeNearbyCatalogue, nearbyMenuItems } = require('../services/nearbyCatalogue.js');

const partner = {
  _id: 'partner-id', name: "L'Épicerie", city: 'Annemasse', address: '2 rue du Marché',
  latitude: 46.196, longitude: 6.235, currency: 'EUR',
  menu: [{ _id: 'product', name: 'Plantain', price: 2, restaurant: 'partner-id' }],
};
const listing = {
  id: 'node-7', source: 'openstreetmap', name: 'L’Épicerie', address: '2 rue du Marche',
  city: 'Annemasse', latitude: 46.1961, longitude: 6.2351,
};

test('a matching directory entry preserves the original partner ID, menu and address', () => {
  const merged = mergeNearbyCatalogue([partner], [listing]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0], partner);
});

test('different streets or cities retain their own listings even when coordinates are close', () => {
  for (const other of [{ ...listing, address: '4 rue du Marché' }, { ...listing, city: 'Gaillard' }]) {
    assert.deepEqual(mergeNearbyCatalogue([partner], [other]), [partner, other]);
  }
});

test('an unknown location is not inferred from a name and a shared listing ID appears only once', () => {
  const unknown = { ...listing, address: '', latitude: null, longitude: null };
  assert.deepEqual(mergeNearbyCatalogue([partner], [unknown, { ...unknown }]), [partner, unknown]);
  assert.deepEqual(mergeNearbyCatalogue([], [listing]), [listing]);
  assert.deepEqual(mergeNearbyCatalogue([partner], []), [partner]);
});

test('different nearby branches with identical addresses remain distinct partners', () => {
  const branch = { ...partner, _id: 'another-branch', latitude: 46.1962, longitude: 6.2352 };
  assert.deepEqual(mergeNearbyCatalogue([partner, branch], []), [partner, branch]);
});

test('dish search indexes only the supplied partners, keeps owner and price, and supports both API menu fields', () => {
  const legacy = {
    id: 'second', name: 'Marché', currency: 'CHF', menu: ['ref'],
    menus: [null, { name: 'Gombo', price: 3 }, { name: 'Riz', restaurant: { id: 'second' } },
      { name: 'Autre commerce', restaurant: 'outside' }],
  };
  const items = nearbyMenuItems([partner, legacy, { menu: [{ name: 'Sans partenaire' }] }]);
  assert.deepEqual(items.map(({ name, restaurantId }) => [name, restaurantId]),
    [['Plantain', 'partner-id'], ['Gombo', 'second'], ['Riz', 'second']]);
  assert.equal(items[0].price, 2);
  assert.equal(items[1].restaurant.currency, 'CHF');
  assert.equal(items[1].restaurant._id, 'second');
  assert.deepEqual(nearbyMenuItems([legacy]).map((item) => item.name), ['Gombo', 'Riz']);
  assert.deepEqual(nearbyMenuItems([]), []);
});
