'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyBuildSettings, EXPECTED } = require('./validate-build-settings.cjs');

const good = () => [{ target: 'AfroEatQA', buildSettings: { ...EXPECTED, TEST_TARGET_NAME: 'Afroeat' } }];
test('resolved QA build settings report only approved names', () => {
  const rows = good();
  rows[0].buildSettings.UNRELATED_ENV_VALUE = 'never-output';
  assert.deepEqual(verifyBuildSettings(rows), { ...EXPECTED, TEST_TARGET_NAME: 'Afroeat' });
});
test('refuse empty, missing, inherited unresolved, or wrong product names', () => {
  for (const key of Object.keys(EXPECTED)) {
    for (const value of ['', undefined, '$(TARGET_NAME)', 'Wrong']) {
      const rows = good();
      rows[0].buildSettings[key] = value;
      assert.throws(() => verifyBuildSettings(rows), new RegExp(key));
    }
  }
});
test('refuse the path observed in the failed job and the app target as test host', () => {
  const rows = good();
  rows[0].buildSettings.FULL_PRODUCT_NAME = '.xctest';
  assert.throws(() => verifyBuildSettings(rows), /FULL_PRODUCT_NAME/);
  const host = good();
  host[0].buildSettings.TEST_TARGET_NAME = 'AfroEatQA';
  assert.throws(() => verifyBuildSettings(host), /TEST_TARGET_NAME/);
});
test('refuse ambiguous QA rows or any second target with same test product', () => {
  assert.throws(() => verifyBuildSettings([]), /exactly one/);
  assert.throws(() => verifyBuildSettings([...good(), ...good()]), /exactly one/);
  const rows = good();
  rows.push({ target: 'Other', buildSettings: { FULL_PRODUCT_NAME: 'AfroEatQA.xctest' } });
  assert.throws(() => verifyBuildSettings(rows), /Duplicate QA product name/);
  const distinct = good();
  distinct.push({ target: 'Afroeat', buildSettings: { FULL_PRODUCT_NAME: 'Afroeat.app' } });
  assert.deepEqual(verifyBuildSettings(distinct), { ...EXPECTED, TEST_TARGET_NAME: 'Afroeat' });
});
