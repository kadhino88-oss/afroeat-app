'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('cart decoration has a stable placeholder on first web render and keeps native icons', () => {
  const cart = fs.readFileSync('app/cart.js', 'utf8');
  const icon = fs.readFileSync('components/CartIcon.js', 'utf8');
  assert.match(cart, /import CartIcon/);
  assert.doesNotMatch(cart, /<Ionicons|@expo\/vector-icons/);
  assert.match(icon, /getServerSnapshot = \(\) => false/);
  assert.match(icon, /getClientSnapshot = \(\) => true/);
  assert.match(icon, /Platform.OS === 'web' && !hydrated/);
  assert.match(icon, /<View aria-hidden style=\{\{ width: size, height: size \}\} \/>/);
  assert.match(icon, /<Ionicons .* accessible=\{false\} aria-hidden/);
});
