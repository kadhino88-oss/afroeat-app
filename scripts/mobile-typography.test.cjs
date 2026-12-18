'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (path) => fs.readFileSync(path, 'utf8');

function luminance(hex) {
  return hex.match(/.{2}/g).map((s, i) => {
    const v = Number.parseInt(s, 16) / 255;
    return (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
  }).reduce((sum, x) => sum + x, 0);
}

test('CTA compact : lisible sur l’or et enroulable avec un texte agrandi', () => {
  const home = read('app/index.web.js');
  const ink = home.match(/ink: '#([0-9A-F]{6})'/)[1];
  const gold = home.match(/gold: '#([0-9A-F]{6})'/)[1];
  assert.match(home, /signupButtonText:\s*\{\s*color: COLORS.ink/);
  assert.match(home, /signupButton:\s*\{[^}]*backgroundColor: COLORS.gold/);
  assert.match(home, /headerCompact:\s*\{[^}]*flexWrap: 'wrap'/);
  assert.match(home, /headerActionsCompact:\s*\{[^}]*flexWrap: 'wrap'/);
  const [dark, light] = [luminance(ink), luminance(gold)].sort((a,b)=>a-b);
  assert.ok((light + 0.05) / (dark + 0.05) >= 4.5);
});

test('panier : noms de plats et de restaurants ne sont pas tronqués en une seule ligne', () => {
  const cart = read('app/cart.js');
  assert.doesNotMatch(cart, /style=\{styles\.(name|restaurantBannerText)\} numberOfLines=\{1\}/);
  assert.match(cart, /name:\s*\{\s*\.\.\.\(Platform.OS === 'web' \? \{ overflowWrap: 'anywhere'/);
  assert.match(cart, /restaurantBannerText:\s*\{[\s\S]*?overflowWrap: 'anywhere'/);
});
