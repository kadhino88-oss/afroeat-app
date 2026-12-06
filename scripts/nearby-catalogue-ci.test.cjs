'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
const service = read('services', 'nearbyCatalogue.js');

test('home and map use canonical nearby partners and keep partner routes distinct', () => {
  const webHome = read('app', 'index.web.js');
  const nativeHome = read('app', '(tabs)', 'index.js');
  const map = read('app', 'map.js');
  assert.ok(webHome.includes('getNearbyRestaurants({ ...params, maxDistance: distance }'));
  assert.match(webHome, /place.source === 'afroeat-partner'/);
  assert.match(webHome, /pathname: '\/restaurant\/\[id\]'/);
  assert.match(nativeHome, /mergeNearbyCatalogue\(partners, publicPlaces\)/);
  assert.match(map, /mergeNearbyCatalogue\(restaurants, discoveredRestaurants\)/);
});

test('search results and dish search use only canonical partners in the selected location', () => {
  const explore = read('app', '(tabs)', 'explore.js');
  assert.ok(explore.includes('getNearbyRestaurants({'));
  assert.ok(explore.includes('maxDistance: radiusKm'));
  assert.ok(explore.includes('getNearbyPlaces({'));
  assert.ok(explore.includes('radius: radiusKm'));
  assert.ok(explore.includes('nearbyMenuItems(restaurants)'));
  assert.doesNotMatch(explore, /getAllMenuItems|getAllRestaurants|searchRestaurants/);
  assert.ok(explore.includes('handleDistanceChange(nextRadius)'));
  assert.ok(service.includes('partner.address'));
});

