'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');
const swift = read('scripts/ios/AfroEatNavigationUITests.swift');
const ruby = read('scripts/ios/add-qa-target.rb');
const json = p => JSON.parse(read(p));
test('QA targets exact app and cart/Explore URLs from current config', () => {
  const {expo} = json('app.json');
  assert.ok(swift.includes('bundleIdentifier: "' + expo.ios.bundleIdentifier + '"'));
  for (const route of ['cart', 'explore?q=poulet%20mafe']) assert.ok(swift.includes(expo.scheme + '://' + route));
  assert.ok(fs.existsSync('app/cart.js'));
  assert.ok(fs.existsSync('app/(tabs)/explore.js'));
});
for (const l of ['en', 'fr']) test('QA expected UI strings match current '+l+' locale', () => {
  const t = json('i18n/locales/'+l+'.json');
  for (const s of [t.auth.role.chooseSpace, t.auth.role.chooseSpaceSubtitle, t.cart.title, t.checkout.emptyCart, t.explore.searchPlaceholder]) assert.ok(swift.includes(s), s);
});
test('UI checks target real source bindings, not only deep-link dispatch', () => {
  assert.match(read('app/auth/role.js'), /t\('auth\.role\.chooseSpace'\)/);
  assert.match(read('app/cart.js'), /t\('cart\.title'\)/);
  assert.match(read('app/cart.js'), /t\('checkout\.emptyCart'\)/);
  const explore = read('app/(tabs)/explore.js');
  assert.match(explore, /routeParams\.q/);
  assert.match(explore, /value=\{query\}/);
  assert.match(explore, /accessibilityLabel=\{t\('explore\.searchPlaceholder'\)\}/);
  assert.match(swift, /\(field\.value as\? String\) == "poulet mafe"/);
});
test('Alert guard is isolated, exact, narrowly scoped and refuses ambiguity', () => {
  assert.match(swift, /label IN\[c\] %@/);
  assert.doesNotMatch(swift, /CONTAINS|firstMatch\.tap\(\)[\s\S]*firstMatch\.tap\(\)/);
  assert.match(swift, /guard candidates\.count == 1/);
  assert.match(swift, /guard alert\.buttons\.count == 2, opens\.count == 1, cancels\.count == 1/);
  assert.match(swift, /if !confirmed \{ confirmed = confirmDeepLinkIfPresent\(\) \}/);
  assert.match(swift, /!springboard\.alerts\.firstMatch\.exists &&\s*!app\.alerts\.firstMatch\.exists && ready\(\)/);
});
test('QA target is a separate UI bundle, writes only generated project, Release scheme', () => {
  assert.match(ruby, /new_target\(:ui_test_bundle/);
  assert.match(ruby, /TEST_TARGET_NAME/);
  assert.match(ruby, /TestTargetID/);
  assert.match(ruby, /scheme\.test_action\.build_configuration = 'Release'/);
  assert.match(ruby, /QA target already exists/);
});
