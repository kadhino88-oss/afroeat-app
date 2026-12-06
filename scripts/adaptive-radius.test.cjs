const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const service = read('services', 'placeService.js');
const explore = read('app', '(tabs)', 'explore.js');

test('Explorer utilise le rayon choisi et propose le rayon suivant au clic', () => {
  assert.doesNotMatch(service, /getNearbyPlacesAdaptive/);
  assert.match(explore, /getNearbyPlaces\(\{[\s\S]*?radius: radiusKm/);
  assert.match(explore, /getNearbyRestaurants\(\{[\s\S]*?maxDistance: radiusKm/);
  assert.match(explore, /onPress=\{\(\) => handleDistanceChange\(nextRadius\)\}/);
});

test('ouverts d\'abord, puis le plus proche à égalité', () => {
  assert.match(explore, /aOpen !== bOpen/);
  assert.match(explore, /aDistance - bDistance/);
});

test('le message d\'élargissement existe dans les 6 langues', () => {
  for (const l of ['de', 'en', 'es', 'fr', 'it', 'zh']) {
    const json = JSON.parse(read('i18n', 'locales', `${l}.json`));
    assert.ok(json.explore.expandRadius.includes('{{km}}'), l);
  }
});

test('lieux publics sans photo : pas de photo de plat trompeuse dans Explorer', () => {
  assert.match(explore, /showPlaceholder = !imageUri/);
  assert.match(explore, /cardImagePlaceholder/);
});

test('aucune photo d\'illustration (unsplash) dans les listes, panier et paiement', () => {
  for (const f of [['app', '(tabs)', 'explore.js'], ['app', 'cart.js'], ['app', 'checkout.js']]) {
    assert.doesNotMatch(read(...f), /images\.unsplash\.com/, f.join('/'));
  }
  assert.doesNotMatch(read('app', '(tabs)', 'index.js'), /getAfricanFoodImage/);
  assert.match(read('components', 'OwnImage.js'), /jamais une photo d'illustration/);
});
