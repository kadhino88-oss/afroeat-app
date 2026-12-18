'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('choisit le logo explicite ou le champ du profil issu des uploads AfroEat', async () => {
  const { restaurantLogo } = await import('../services/merchantBrand.js');
  const api = 'https://afroeat-api.example.invalid/api';
  const own = api + '/images/0123456789abcdef01234567';
  const logo = 'https://restaurant.example.invalid/logo.png';
  const cover = 'https://restaurant.example.invalid/cover.jpg';
  assert.equal(restaurantLogo({ logo, image: own, coverImage: cover }, api), logo);
  assert.equal(restaurantLogo({ image: own, coverImage: cover }, api), own);
  assert.equal(restaurantLogo({ coverImage: cover }, api), '');
  assert.equal(restaurantLogo({ image: own, coverImage: own }, api), '');
  assert.equal(restaurantLogo({ image: 'https://lh3.googleusercontent.com/photo' }, api), '');
  assert.equal(restaurantLogo({ image: 'https://other.example.invalid/api/images/0123456789abcdef01234567' }, api), '');
  assert.equal(restaurantLogo({ image: own + '?arbitraire=1' }, api), '');
});

test('initiales Unicode et URL HTTPS sans données intégrées ni identifiants', async () => {
  const { merchantInitials, normalizeMerchantLogo } = await import('../services/merchantBrand.js');
  assert.equal(merchantInitials('Épices du marché'), 'ÉD');
  assert.equal(merchantInitials('Néo'), 'NÉ');
  assert.equal(merchantInitials('   '), '—');
  assert.equal(normalizeMerchantLogo('file:///tmp/photo.png'), '');
  assert.equal(normalizeMerchantLogo('data:image/png;base64,AAAA'), '');
  assert.equal(normalizeMerchantLogo('http://restaurant.example.invalid/logo.jpg'), '');
  assert.equal(normalizeMerchantLogo('https://login:password@restaurant.example.invalid/logo.jpg'), '');
  assert.equal(normalizeMerchantLogo('  https://restaurant.example.invalid/logo.jpg  '), 'https://restaurant.example.invalid/logo.jpg');
});

test('la fiche et le panier utilisent le badge commerçant, séparé de la photo du plat', () => {
  const detail = fs.readFileSync('app/restaurant/[id].js', 'utf8');
  const cart = fs.readFileSync('app/cart.js', 'utf8');
  const store = fs.readFileSync('context/CartContext.js', 'utf8');
  const badge = fs.readFileSync('components/MerchantLogo.js', 'utf8');
  assert.match(detail, /logo: restaurantLogo\(data, API_BASE_URL\)/);
  assert.match(detail, /restaurantLogo: restaurant.logo,/);
  assert.match(detail, /<MerchantLogo uri=\{restaurant.logo\}/);
  assert.match(cart, /<MerchantLogo uri=\{cartRestaurantLogo\}/);
  assert.match(store, /restaurantLogo: normalizeMerchantLogo\(item\?\.restaurantLogo\)/);
  assert.match(badge, /onError=\{\(\) => setFailed\(true\)\}/);
});
