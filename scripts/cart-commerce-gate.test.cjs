'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const test = require('node:test');
const source = fs.readFileSync('app/cart.js', 'utf8');

test('a saved basket checks ordering availability on focus and only explicit true unlocks the CTA', () => {
  assert.match(source, /useFocusEffect\([\s\S]+?restaurantCommerceStatusEndpoint\(API_ENDPOINTS.restaurants.commerceStatus, commerceRestaurantId\)/);
  assert.match(source, /readMarketplaceCommerceStatus\(payload\)/);
  assert.match(source, /canStartCheckout = commerceStatus === 'open'/);
  assert.match(source, /handleCheckout = useCallback\(\(\) => \{\s*if \(!canStartCheckout/);
  assert.match(source, /\{canStartCheckout \? \([\s\S]+?onPress=\{handleCheckout\}[\s\S]+?restaurant.onlineOrderComingSoon/);
});

test('a closed, loading or unavailable shop shows neither guest checkout instructions nor a role warning', () => {
  assert.match(source, /\{canStartCheckout && !isLoggedIn && safeCartItems.length > 0 && \(\s*<View style=\{styles.guestBanner\}/);
  assert.match(source, /\{canStartCheckout && isLoggedIn && role !== 'client' && safeCartItems.length > 0 && \(\s*<View style=\{styles.roleWarningBanner\}/);
  assert.match(source, /canStartCheckout \? t\('checkout.orderingAt', \{ restaurant: cartRestaurantName \}\) : cartRestaurantName/);
});
