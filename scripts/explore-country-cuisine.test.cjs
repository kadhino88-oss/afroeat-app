'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isCountryCuisineFilter,
  matchesRestaurantCuisineCountry,
  matchesDishCuisineCountry,
} = require('../services/exploreCuisine.cjs');

const root = path.join(__dirname, '..');
const explore = fs.readFileSync(path.join(root, 'app', '(tabs)', 'explore.js'), 'utf8');

for (const [label, slug] of [
  ['Malienne', 'malienne'],
  ['Algérienne', 'algerienne'],
  ['Tunisienne', 'tunisienne'],
]) {
  test(`Explore exposes the ${label} cuisine filter`, () => {
    assert.ok(explore.includes(`'${label}'`), `missing filter label ${label}`);
    assert.ok(explore.includes(`${label}: '${slug}'`), `missing translation slug for ${label}`);
    assert.equal(isCountryCuisineFilter(slug), true);
  });
}

for (const locale of ['de', 'en', 'es', 'fr', 'it', 'zh']) {
  test(`locale ${locale} includes country cuisine labels`, () => {
    const file = path.join(root, 'i18n', 'locales', `${locale}.json`);
    const content = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const key of ['malienne', 'algerienne', 'tunisienne']) {
      assert.equal(typeof content.cuisines?.[key], 'string', `missing cuisines.${key}`);
      assert.ok(content.cuisines[key].length > 0, `empty cuisines.${key}`);
    }
  });
}

test('home drinks shortcut opens the matching Explore category', () => {
  const home = fs.readFileSync(path.join(root, 'app', '(tabs)', 'index.js'), 'utf8');
  assert.match(home, /titleKey: 'home\.categories\.drinks'/);
  assert.match(home, /route: '\/\(tabs\)\/explore\?category=drinks'/);
  assert.match(explore, /drinks:\s*'Boissons'/);
  assert.match(explore, /normalizedFilter === 'boissons'/);
});

for (const locale of ['de', 'en', 'es', 'fr', 'it', 'zh']) {
  test(`locale ${locale} includes the drinks category`, () => {
    const file = path.join(root, 'i18n', 'locales', `${locale}.json`);
    const content = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(typeof content.home?.categories?.drinks, 'string');
    assert.ok(content.home.categories.drinks.length > 0);
    assert.equal(typeof content.cuisines?.boissons, 'string');
    assert.ok(content.cuisines.boissons.length > 0);
  });
}

test('home and Explore both expose North and Southern Africa', () => {
  const home = fs.readFileSync(path.join(root, 'app', '(tabs)', 'index.js'), 'utf8');
  for (const label of ['Afrique du Nord', 'Afrique australe']) {
    assert.ok(home.includes(`'${label}'`), `home is missing ${label}`);
    assert.ok(explore.includes(`'${label}'`), `Explore is missing ${label}`);
  }
});

test('restaurant catalog does not label partners as African cuisine when cuisine is missing', () => {
  assert.ok(explore.includes("const cuisine = normalizeText(item?.cuisine, 'Cuisine à préciser');"));
  assert.ok(explore.includes("name: normalizeText(item?.name, 'Restaurant'),"));
  assert.ok(!explore.includes("'Cuisine africaine'"));
  const service = fs.readFileSync(path.join(root, 'services', 'restaurantService.js'), 'utf8');
  assert.ok(service.includes("cuisine: normalizeText(item?.cuisine, 'Cuisine à préciser'),"));
  assert.ok(!service.includes("cuisine: normalizeText(item?.cuisine, 'Africaine')"));
});

test('Explore matches common fast-food format variants', () => {
  const categoryTerms = explore.slice(explore.indexOf('const categoryTerms = {'), explore.indexOf('const matchesCuisineFormat =', explore.indexOf('const categoryTerms = {')));
  assert.ok(categoryTerms.includes("pizza: ['pizza', 'pizzeria']"));
  assert.ok(categoryTerms.includes("burgers: ['burger', 'burgers', 'hamburger', 'cheeseburger']"));
  assert.ok(categoryTerms.includes("tacos: ['taco', 'tacos', 'tacos français']"));
  assert.ok(categoryTerms.includes("grillades: ['grillade', 'grillades', 'grill', 'grilled', 'barbecue', 'bbq', 'braisé', 'braise']"));
  assert.ok(explore.includes('matchesCuisineFormat ||'));
});

test('homepage search includes restaurant categories and descriptions', () => {
  const home = fs.readFileSync(path.join(root, 'app', '(tabs)', 'index.js'), 'utf8');
  assert.ok(home.includes('const discoveryText = normalizeSearch(['));
  assert.ok(home.includes('...(Array.isArray(item?.categories) ? item.categories : [])'));
  assert.ok(home.includes('item?.businessType,'));
  assert.ok(home.includes('item?.description,'));
  assert.ok(home.includes('discoveryText.includes(query)'));
});

test('O’Saveurs apparaît selon les spécialités annoncées, pas le pays de l’adresse', () => {
  const osaveurs = { cuisine: 'Africaine', country: 'France', description: 'Spécialités ivoiriennes et sénégalaises.' };
  assert.equal(matchesRestaurantCuisineCountry('Ivoirienne', osaveurs), true);
  assert.equal(matchesRestaurantCuisineCountry('Sénégalaise', osaveurs), true);
  assert.equal(matchesRestaurantCuisineCountry('Marocaine', osaveurs), false);
});

test('les langues et circonscriptions distinctes ne sont pas confondues', () => {
  assert.equal(matchesRestaurantCuisineCountry('Sud-africaine', { cuisine: 'South African' }), true);
  assert.equal(matchesRestaurantCuisineCountry('Marocaine', { cuisine: 'Moroccan' }), true);
  assert.equal(matchesRestaurantCuisineCountry('Nigériane', { cuisine: 'Nigérienne' }), false);
  assert.equal(matchesRestaurantCuisineCountry('Malienne', { name: 'Malibu Pizza', country: 'Mali' }), false);
  assert.equal(matchesRestaurantCuisineCountry('Ivoirienne', { cuisine: 'Halal et grillades' }), false);
});

test('un plat ne reçoit pas tous les pays du restaurant mixte', () => {
  const mixed = { cuisine: 'Africaine', description: 'Spécialités ivoiriennes et sénégalaises' };
  const clear = { name: 'Plat végétarien', cuisine: 'Ivoirienne' };
  assert.equal(matchesDishCuisineCountry('Ivoirienne', clear, mixed), true);
  assert.equal(matchesDishCuisineCountry('Sénégalaise', clear, mixed), false);
  assert.equal(matchesDishCuisineCountry('Ivoirienne', { name: 'Riz' }, mixed), false);
  assert.equal(matchesDishCuisineCountry('Ivoirienne', { name: 'Riz' }, { cuisine: 'Ivoirienne' }), true);
  assert.equal(matchesDishCuisineCountry('Ivoirienne', { name: 'Riz' }, { cuisine: 'Ivoirienne, Sénégalaise' }), false);
  assert.equal(matchesDishCuisineCountry('Ivoirienne', { name: 'Riz', cuisine: 'Béninoise' }, { cuisine: 'Ivoirienne' }), false);
});
