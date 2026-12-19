'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('accepte les champs de logo explicites et ne confond pas photo et logo', async () => {
  const { restaurantLogo } = await import('../services/merchantBrand.js');
  const photo = 'https://afroeat-api.example.invalid/api/images/0123456789abcdef01234567';
  const logo = 'https://restaurant.example.invalid/logo.png';
  assert.equal(restaurantLogo({ logo, image: photo }), logo);
  assert.equal(restaurantLogo({ logoUrl: logo, image: photo }), logo);
  assert.equal(restaurantLogo({ coverImage: photo, image: photo }), '');
  assert.equal(restaurantLogo({ image: photo }), '');
});

test('O’Saveurs récupère le logo officiel si son ancien fichier est référencé', async () => {
  const { restaurantLogo } = await import('../services/merchantBrand.js');
  const _id = '6afd85d73dfb3ecddcef3bf8';
  const obsolete = 'https://afroeat-api-staging.vercel.app/api/images/6afcbba8e5024185c0bd1ff0';
  const official = 'https://osaveursdafrique.com/assets/logo.webp';
  const updated = 'https://osaveursdafrique.com/new-logo.webp';
  assert.equal(restaurantLogo({ _id, logo: obsolete }), official);
  assert.equal(restaurantLogo({ _id, logo: updated }), updated);
  assert.equal(restaurantLogo({ _id }), official);
  assert.equal(restaurantLogo({ name: "O’Saveurs d’Afrique" }), '');
});

test('utilise les logos des sites officiels pour deux entrées non renseignées du catalogue', async () => {
  const { restaurantLogo } = await import('../services/merchantBrand.js');
  const nyala = restaurantLogo({ _id: '6b099882046072242ae86236' });
  const le224 = restaurantLogo({ _id: '6b099881046072242ae8621e' });
  assert.equal(nyala, 'https://nyalabarka.ch/images/NYALA/logoNYALAmobile.png');
  assert.equal(new URL(le224).hostname, 'framerusercontent.com');
  assert.equal(restaurantLogo({ name: 'Le 224' }), '');
});

test('URL HTTPS sans données intégrées ni identifiants', async () => {
  const { normalizeMerchantLogo } = await import('../services/merchantBrand.js');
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
  assert.match(detail, /logo: restaurantLogo\(data\)/);
  assert.match(detail, /restaurantLogo: restaurant.logo,/);
  assert.match(detail, /<MerchantLogo uri=\{restaurant.logo\}/);
  assert.match(cart, /<MerchantLogo uri=\{cartRestaurantLogo\}/);
  assert.match(store, /restaurantLogo: normalizeMerchantLogo\(item\?\.restaurantLogo\)/);
  assert.match(badge, /contentFit="contain"/);
  assert.match(badge, /<Ionicons name=\{icon\}/);
  assert.doesNotMatch(badge, /merchantInitials/);
  assert.match(badge, /onError=\{\(\) => setFailed\(true\)\}/);
});
