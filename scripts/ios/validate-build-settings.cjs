'use strict';
const fs = require('node:fs');

const EXPECTED = Object.freeze({
  TARGET_NAME: 'AfroEatQA',
  PRODUCT_NAME: 'AfroEatQA',
  PRODUCT_MODULE_NAME: 'AfroEatQA',
  PRODUCT_BUNDLE_IDENTIFIER: 'com.bkentreprise.afroeat.qa.uitests',
  FULL_PRODUCT_NAME: 'AfroEatQA.xctest',
  WRAPPER_NAME: 'AfroEatQA.xctest',
  EXECUTABLE_NAME: 'AfroEatQA',
});

function verifyBuildSettings(rows) {
  if (!Array.isArray(rows)) throw new Error('Expected xcodebuild JSON array');
  const candidates = rows.filter((row) => row && row.target === 'AfroEatQA');
  if (candidates.length !== 1) throw new Error('Expected exactly one AfroEatQA settings row');
  const settings = candidates[0].buildSettings;
  if (!settings || typeof settings !== 'object') throw new Error('Missing QA build settings');
  const report = {};
  for (const [key, expected] of Object.entries(EXPECTED)) {
    if (settings[key] !== expected) throw new Error(`QA ${key} does not resolve to ${expected}`);
    report[key] = settings[key];
  }
  const app = settings.TEST_TARGET_NAME;
  // Validate without printing general build settings, which may contain environment values.
  if (typeof app !== 'string' || !/^[A-Za-z][A-Za-z0-9_ -]*$/.test(app) || app === 'AfroEatQA') {
    throw new Error('Invalid QA TEST_TARGET_NAME');
  }
  report.TEST_TARGET_NAME = app;
  for (const row of rows) {
    if (row !== candidates[0] && row?.buildSettings?.FULL_PRODUCT_NAME === EXPECTED.FULL_PRODUCT_NAME) {
      throw new Error('Duplicate QA product name in resolved build settings');
    }
  }
  // Only report explicitly verified, non-sensitive target metadata.
  return report;
}

module.exports = { verifyBuildSettings, EXPECTED };
if (require.main === module) {
  try {
    const result = verifyBuildSettings(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('AfroEatQA build settings preflight failed:', error instanceof SyntaxError ? 'Invalid Xcode JSON output' : error.message);
    process.exitCode = 1;
  }
}
