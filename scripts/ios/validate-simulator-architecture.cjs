'use strict';
const fs = require('node:fs');
function verifyArchitecture(rows, target) {
  if (!Array.isArray(rows)) throw new Error('Expected settings array');
  const matches = rows.filter(row => row?.target === target);
  if (matches.length !== 1) throw new Error('Expected one target settings row');
  const s = matches[0].buildSettings;
  if (!s || s.ARCHS !== 'arm64' || s.ONLY_ACTIVE_ARCH !== 'YES' ||
      s.PLATFORM_NAME !== 'iphonesimulator' || s.CONFIGURATION !== 'Release' || String(s.GCC_OPTIMIZATION_LEVEL) !== '0' ||
      s.SWIFT_OPTIMIZATION_LEVEL !== '-Onone') {
    throw new Error('Expected Release-config ARM64 simulator, QA-only native optimization off');
  }
  if (String(s.EXCLUDED_ARCHS || '').split(/\s+/).includes('arm64')) {
    throw new Error('Active ARM64 architecture is excluded');
  }
  return { target, ARCHS: s.ARCHS, ONLY_ACTIVE_ARCH: s.ONLY_ACTIVE_ARCH,
    PLATFORM_NAME: s.PLATFORM_NAME, CONFIGURATION: s.CONFIGURATION, GCC_OPTIMIZATION_LEVEL: s.GCC_OPTIMIZATION_LEVEL,
    SWIFT_OPTIMIZATION_LEVEL: s.SWIFT_OPTIMIZATION_LEVEL };
}
module.exports = {verifyArchitecture};
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 6 || args[1] !== 'AfroEatQA' || args[5] !== 'RNReanimated') throw new Error('Expected QA, app, Reanimated settings');
    for (let i=0; i<args.length; i+=2) {
      console.log(JSON.stringify(verifyArchitecture(JSON.parse(fs.readFileSync(args[i],'utf8')),args[i+1])));
    }
  } catch {
    console.error('ARM64 simulator architecture preflight failed');
    process.exitCode = 1;
  }
}
