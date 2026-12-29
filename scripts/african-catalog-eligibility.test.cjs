'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isAfricanPlace } = require('../services/africanCatalogEligibility.cjs');
const { normalizeCatalogSearch } = require('../services/searchNormalization.cjs');
const cuisineFilters = require('../services/exploreCuisine.cjs');

const root = path.join(__dirname, '..');
const explore = fs.readFileSync(path.join(root, 'app', '(tabs)', 'explore.js'), 'utf8');
const home = fs.readFileSync(path.join(root, 'app', '(tabs)', 'index.js'), 'utf8');

// The public API may return menu rows well beyond the current area.
// Representative records from the public GET catalogue, with synthetic IDs.
const osaveurs = { _id: 'os', name: "O'saveurs d'Afrique", cuisine: 'Africaine', isOpen: true };
const le224 = { _id: '224', name: 'Le 224', cuisine: 'Africaine', isOpen: true };
const nyala = { _id: 'nyala', name: 'Nyala Barka', cuisine: 'Africaine' };
const bombay = { _id: 'bombay', name: 'Bombay Snacks', cuisine: 'Indienne, fast-food halal', isOpen: true };
const far = ['Berlin', 'Bruxelles', 'Paris', 'Lyon', 'Masso'].map((name, i) => ({ _id: 'far-' + i, name, cuisine: 'Africaine' }));
const nearby10 = [osaveurs, le224, nyala];
const nearby100 = [...nearby10, bombay];
const makeDish = (name, restaurant) => ({ name, restaurant, available: true });
const dishes = [
  ...['Red Bull', 'Schweppes Agrumes', 'Fanta Citron', 'Sprite', 'Eau gazeuse', 'Fuze Tea', 'Dada Cherry', 'Dada Cola'].map((n) => makeDish(n, bombay)),
  makeDish('Red Bull', osaveurs),
  makeDish('Mafé poulet', osaveurs),
  makeDish('Mafé Viande ou Poulet', le224),
  ...far.map((r) => makeDish('Mafé poulet', r)),
];

const idStart = explore.indexOf('const getDishRestaurantId =');
const idEnd = explore.indexOf('// Photo propre', idStart);
assert.ok(idStart >= 0 && idEnd > idStart);
const getDishRestaurantId = new Function('normalizeText',
  explore.slice(idStart, idEnd) + '\nreturn getDishRestaurantId;'
)((value) => String(value ?? '').trim());

const searchStart = explore.indexOf('  const matchingDishes = useMemo');
const searchEnd = explore.indexOf('  const resultCount =', searchStart);
assert.ok(searchStart >= 0 && searchEnd > searchStart);
const match = new Function('useMemo', 'normalizeSearch', 'query', 'activeFilter', 'allDishes',
  'restaurantsById', 'getDishRestaurantId', 'openOnly', 'cuisineFilters',
  explore.slice(searchStart, searchEnd) + '\nreturn matchingDishes;'
);
const eligible = (rows) => rows.filter(isAfricanPlace);
const search = (rows, query) => match((fn) => fn(), normalizeCatalogSearch, query, 'Tous', dishes,
  new Map(eligible(rows).map((r) => [String(r._id), r])), getDishRestaurantId, false, cuisineFilters);
const restaurantNames = (rows) => rows.map((d) => d.restaurant.name);

test('African qualification mirrors directory evidence; generic halal and foreign cuisine are not proof', () => {
  assert.equal(isAfricanPlace(bombay), false);
  assert.deepEqual(eligible(nearby100), nearby10);
  assert.deepEqual(eligible(nearby10), nearby10);
  assert.equal(isAfricanPlace({ name: 'La Gazelle', cuisine: 'Érythréenne' }), true);
  assert.equal(isAfricanPlace({ name: 'B Chef', cuisine: 'Fast food halal' }), false);
  assert.equal(isAfricanPlace({ name: 'Cuisine Marocaine', cuisine: 'Marocaine' }), true);
});

test('Explorer only returns dishes of eligible nearby merchants', () => {
  assert.equal(search(nearby10, 'Bombay Snacks').length, 0);
  assert.equal(search(nearby100, 'Bombay Snacks').length, 0);
  assert.deepEqual(restaurantNames(search(nearby10, 'poulet mafe')), [osaveurs.name, le224.name]);
  assert.deepEqual(restaurantNames(search(nearby10, 'red bull')), [osaveurs.name]);
  assert.equal(search([], 'poulet mafe').length, 0);
  assert.equal(search(nearby10, 'zzzzz').length, 0);
});

test('Both discovery screens qualify partner cards before exposing dish results', () => {
  assert.equal((explore.match(/\.filter\(\(item\) => item\?\._id && africanCatalogEligibility\.isAfricanPlace\(item\)\)/g) || []).length, 1);
  assert.doesNotMatch(explore, /searchRestaurants|getAllRestaurants|categoryRestaurant/);
  assert.match(explore, /const restaurant = restaurantsById\.get\(String\(restaurantId\)\);[\s\S]*?if \(!restaurant\) return false;/);
  assert.match(home, /\.filter\(\(item\) => item\?\._id && !isPublicDirectoryPlace\(item\) && africanCatalogEligibility\.isAfricanPlace\(item\)\)/);
  assert.match(home, /if \(!nearbyPartnerIds\.has\(getDishRestaurantId\(dish\)\)\) return false;/);
});

test('Mali is a full country/demonym, not a Malibu or Malik name prefix', () => {
  for (const name of ['Malibu Bar', 'Malik Food']) assert.equal(isAfricanPlace({ name, cuisine: 'Fast food' }), false, name);
  for (const cuisine of ['Mali', 'Malien', 'Malienne', 'Maliens', 'Maliennes', 'Malian', 'Malians']) assert.equal(isAfricanPlace({ name: 'Table QA', cuisine }), true, cuisine);
  assert.equal(isAfricanPlace({ name: 'Malibu', cuisine: 'Marocaine' }), true);
});

test('catalogue quarantine applies only to the contradicted exact public listing', () => {
  const { isQuarantinedDirectoryPlace } = require('../services/africanCatalogEligibility.cjs');
  assert.equal(isQuarantinedDirectoryPlace({ id: 'osm-curated-yamba-geneve', name: 'Yamba' }), true);
  assert.equal(isQuarantinedDirectoryPlace({ _id: 'osm-curated-yamba-geneve' }), true);
  assert.equal(isQuarantinedDirectoryPlace({ id: 'a-new-listing', name: 'Yamba Dakar' }), false);
  assert.equal(isQuarantinedDirectoryPlace(null), false);
  assert.equal(isAfricanPlace({ name: 'Yamba Dakar', cuisine: 'Sénégalaise' }), true);
  assert.equal(isAfricanPlace({ name: 'Yamba', cuisine: 'Mexican' }), false);
});

test('all public list services and the web discovery home use the shared classification', () => {
  const restaurants = fs.readFileSync(path.join(root, 'services', 'restaurantService.js'), 'utf8');
  const places = fs.readFileSync(path.join(root, 'services', 'placeService.js'), 'utf8');
  const web = fs.readFileSync(path.join(root, 'app', 'index.web.js'), 'utf8');
  assert.equal((restaurants.match(/normalizeRestaurantListResponse\(data\)\.filter\(africanCatalogEligibility\.isAfricanPlace\)/g) || []).length, 3);
  assert.equal((restaurants.match(/return normalizeRestaurantListResponse\(data\);/g) || []).length, 1);
  assert.match(places, /filter\(place => !africanCatalogEligibility\.isQuarantinedDirectoryPlace\(place\)\)/);
  assert.match(web, /return africanCatalogEligibility\.isAfricanPlace\(place\);/);
  for (const cuisine of ['Égyptienne', 'Tunisienne', 'Marocaine', 'Mozambicaine', 'Burundaise', 'Congolaise']) {
    assert.equal(isAfricanPlace({ name: 'Table', cuisine }), true, cuisine);
  }
});
