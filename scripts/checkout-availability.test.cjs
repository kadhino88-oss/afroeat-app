'use strict';

const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../app/checkout.js'), 'utf8');
const read = readFileSync(join(__dirname, '../services/marketplaceCommerce.js'), 'utf8');
const start = source.indexOf('  useFocusEffect(');
const end = source.indexOf('  const [loading', start);

function runFocus(apiGet, env = {}, origin) {
  const values = [];
  let onFocus;
  vm.runInNewContext(read.replaceAll('export function ', 'function ') + source.slice(start, end), {
    apiGet,
    process: { env },
    ...(origin ? { location: { origin } } : {}),
    API_ENDPOINTS: { restaurants: { commerceStatus: 'commerce-status' } },
    commerceRestaurantId: '6afd85d73dfb3ecddcef3bf8',
    useFocusEffect: (callback) => { onFocus = callback; },
    useCallback: (callback) => callback,
    setCommerceStatus: (value) => values.push(value),
  });
  return { values, onFocus };
}

const settle = () => new Promise(setImmediate);

test('checkout uses current commerce status, failing closed when missing or unavailable', async () => {
  for (const [result, expected] of [
    [{ marketplaceCommerceEnabled: true }, 'open'],
    [{ marketplaceCommerceEnabled: false }, 'not-yet'],
    [{ marketplaceCommerceEnabled: 'true' }, 'unavailable'],
    [null, 'unavailable'],
    [new Error('offline'), 'unavailable'],
  ]) {
    const { values, onFocus } = runFocus(async (endpoint) => {
      assert.equal(endpoint, 'commerce-status?restaurantId=6afd85d73dfb3ecddcef3bf8');
      if (result instanceof Error) throw result;
      return result;
    });
    onFocus();
    await settle();
    assert.deepEqual(values, ['checking', expected]);
  }
});

test('a late response from a previous visit cannot reopen checkout', async () => {
  let resolveFirst;
  let call = 0;
  const { values, onFocus } = runFocus(() => ++call === 1
    ? new Promise((resolve) => { resolveFirst = resolve; })
    : Promise.resolve({ marketplaceCommerceEnabled: false }));
  onFocus()();
  onFocus();
  await settle();
  resolveFirst({ marketplaceCommerceEnabled: true });
  await settle();
  assert.deepEqual(values, ['checking', 'checking', 'checking', 'not-yet']);
});

test('checkout blocks addresses, quote, order and login prompts while closed', () => {
  assert.match(source, /if \(!orderingOpen \|\| !isLoggedIn[^\n]+\n[\s\S]*?listMyAddresses\(token\)/);
  assert.match(source, /!orderingOpen \|\|\s*!isLoggedIn \|\|\s*!isClient[\s\S]*?getOrderQuote\(/);
  assert.match(source, /const handleOrder = useCallback\(async \(\) => \{[\s\S]*?if \(!orderingOpen \|\| orderInProgressRef\.current\) return;/);
  const closed = source.indexOf('  if (!orderingOpen) {');
  const login = source.indexOf('  if (!isLoggedIn) {\n    return (\n      <FadeInView');
  assert.ok(closed >= 0 && closed < login);
  assert.match(source.slice(closed, login), /onlineOrderComingSoon[\s\S]*?router\.replace\('\/cart'\)/);
});

test('checkout focuses can only open sandbox on the designated preview origin', async () => {
  const env = { EXPO_PUBLIC_APP_ENV: 'preview', EXPO_PUBLIC_API_URL: 'https://afroeat-api-test.vercel.app/api' };
  const payload = { marketplaceCommerceEnabled: false, marketplaceTestCommerceEnabled: true };
  for (const [origin, expected] of [
    ['https://afroeat-app-test.vercel.app', 'open'],
    ['https://afroeat-app.vercel.app', 'unavailable'],
  ]) {
    const { values, onFocus } = runFocus(async () => payload, env, origin);
    onFocus();
    await settle();
    assert.deepEqual(values, ['checking', expected]);
  }
});
