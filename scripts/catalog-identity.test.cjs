const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const partner = {
  _id: '6afd85d73dfb3ecddcef3bf8', name: "O'saveurs d'Afrique",
  address: '14b rue du commerce', city: 'Annemasse',
};
const alias = {
  id: 'osm-curated-o-saveurs-d-afrique-annemasse', name: "O'Saveurs d'Afrique",
  address: '5 avenue Pasteur, 74100 Annemasse', city: 'Annemasse',
};
const afriK = { id: 'osm-curated-afri-k-food-annemasse', name: 'Afri K Food', city: 'Annemasse' };
const directoryBranch = {
  ...alias, id: 'another-osaveurs', address: '7 rue du Commerce', latitude: 46.19419, longitude: 6.23518,
};

test('conserve la fiche O’Saveurs avec menu, une fois, sans écarter Afri K Food ou une succursale voisine', async () => {
  const { mergeCatalogPlaces } = await import('../services/catalogIdentity.js');
  assert.deepEqual(mergeCatalogPlaces([partner, partner], [alias, afriK, afriK, directoryBranch]),
    [partner, afriK, directoryBranch]);
  assert.deepEqual(mergeCatalogPlaces([], [alias, afriK]), [alias, afriK]);
  assert.deepEqual(mergeCatalogPlaces([{ ...partner, _id: 'autre' }], [alias]).map(p => p._id || p.id),
    ['autre', alias.id]);
});

test('fusionne les accents et apostrophes pour la même adresse, pas pour une autre ville ou une adresse inconnue', async () => {
  const { mergeCatalogPlaces } = await import('../services/catalogIdentity.js');
  const publicCopy = { id: 'public-copy', name: 'Ô Saveurs d’Afrique', address: '14B, rue du Commerce', city: 'Annemasse' };
  const otherCity = { ...publicCopy, id: 'other-city', city: 'Cranves-Sales' };
  assert.deepEqual(mergeCatalogPlaces([partner], [publicCopy, otherCity]), [partner, otherCity]);
  const unknown = { ...partner, address: 'Adresse non disponible' };
  const unknown2 = { ...publicCopy, address: unknown.address };
  assert.deepEqual(mergeCatalogPlaces([unknown], [unknown2]), [unknown, unknown2]);
});

test('Accueil et Explorer privilégient le catalogue, la vitrine publique évite les doublons par ID', () => {
  const home = fs.readFileSync('app/(tabs)/index.js', 'utf8');
  const explore = fs.readFileSync('app/(tabs)/explore.js', 'utf8');
  const landing = fs.readFileSync('app/index.web.js', 'utf8');
  assert.equal((home.match(/mergeCatalogPlaces\(partners, publicPlaces\)/g) || []).length, 2);
  assert.match(explore, /mergeCatalogPlaces\(categoryRestaurants \?\? restaurants, publicPlaces\)/);
  assert.match(landing, /setNearby\(uniqueDirectoryPlaces\(places\)\)/);
});

test('frais et délais de livraison masqués pendant la vérification, la fermeture ou une erreur API', async () => {
  const s = fs.readFileSync('app/(tabs)/index.js', 'utf8');
  const { readMarketplaceCommerceStatus, canOrderAtRestaurant } = await import('../services/marketplaceCommerce.js');
  for (const payload of [undefined, {}, { marketplaceCommerceEnabled: false }, { marketplaceCommerceEnabled: 'true' }]) {
    assert.equal(canOrderAtRestaurant(readMarketplaceCommerceStatus(payload), { isOpen: true }), false);
  }
  assert.equal(canOrderAtRestaurant('checking', { isOpen: true }), false);
  assert.equal(canOrderAtRestaurant('open', { isOpen: false }), false);
  assert.equal(canOrderAtRestaurant('open', { isOpen: true, onlineOrderingEligible:true }), true);
  assert.equal(canOrderAtRestaurant('open', { isOpen: true }), false);
  assert.match(s, /useFocusEffect\([\s\S]*?refreshCommerceStatus\(\)/);
  assert.match(s, /apiGet\(API_ENDPOINTS.restaurants.commerceStatus\)/);
  assert.match(s, /showDelivery = !isPublicListing && canOrderAtRestaurant\(commerceStatus, item\)/);
  assert.match(s, /const deliveryTime = showDelivery \?/);
  assert.match(s, /const deliveryFee = showDelivery\s*\?/);
});
