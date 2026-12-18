'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (file) => fs.readFileSync(file, 'utf8');

test('panier : les contrôles de ligne peuvent défiler sans être couverts par le récapitulatif', () => {
  const text = read('app/cart.js');
  assert.match(text, /style=\{styles.cartList\}/);
  assert.match(text, /cartList:\s*\{\s*flex: 1,\s*minHeight: 0/);
  assert.match(text, /footer:\s*\{\s*flexShrink: 0/);
  assert.doesNotMatch(text, /footer:\s*\{\s*position:\s*'absolute'/);
  assert.match(text, /safeCartItems.length > 0 && <View style=\{styles.footer\}>/);
});

test('connexion : champs et état du mot de passe accessibles dans les six langues', () => {
  const text = read('app/auth/login.js');
  assert.match(text, /accessibilityLabel=\{t\('auth.login.emailLabel'\)\}/);
  assert.match(text, /accessibilityLabel=\{t\('auth.login.passwordLabel'\)\}/);
  assert.match(text, /accessibilityLabel=\{t\(showPassword \? 'auth.login.hidePassword' : 'auth.login.showPassword'\)\}/);
  for (const locale of ['de', 'en', 'es', 'fr', 'it', 'zh']) {
    const { showPassword, hidePassword } = JSON.parse(read('i18n/locales/' + locale + '.json')).auth.login;
    assert.ok(showPassword && hidePassword && showPassword !== hidePassword, locale);
  }
});

test('accueil compact et fiche : la connexion et le panier gardent un nom et un rôle', () => {
  const home = read('app/index.web.js');
  const restaurant = read('app/restaurant/[id].js');
  assert.match(home, /styles.loginButton, compact && styles.loginButtonCompact[\s\S]*?accessibilityRole="link"[\s\S]*?accessibilityLabel=\{t\('nav.signIn'\)\}/);
  assert.doesNotMatch(home, /!compactActions \? <Pressable style=\{styles.loginButton\}/);
  assert.match(home, /<View style=\{styles.marqueeWrap\} aria-hidden>/);
  assert.match(restaurant, /onPress=\{handleOpenCart\}\s*accessibilityRole="button"\s*accessibilityLabel=\{t\('nav.cart'\)\}/);
});
