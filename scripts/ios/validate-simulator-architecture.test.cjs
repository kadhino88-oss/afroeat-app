'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {verifyArchitecture} = require('./validate-simulator-architecture.cjs');
const settings = {ARCHS:'arm64',ONLY_ACTIVE_ARCH:'YES',PLATFORM_NAME:'iphonesimulator',CONFIGURATION:'Release',GCC_OPTIMIZATION_LEVEL:'0',SWIFT_OPTIMIZATION_LEVEL:'-Onone'};
const rows = (overrides={}) => [{target:'RNReanimated',buildSettings:{...settings,...overrides}}];
test('native Release simulator ARM64',()=>assert.deepEqual(verifyArchitecture(rows(),'RNReanimated'),{target:'RNReanimated',...settings}));
for (const override of [{ARCHS:'arm64 x86_64'},{ARCHS:'x86_64'},{ONLY_ACTIVE_ARCH:'NO'},{PLATFORM_NAME:'iphoneos'},{CONFIGURATION:'Debug'},{EXCLUDED_ARCHS:'arm64'},{GCC_OPTIMIZATION_LEVEL:'s'},{SWIFT_OPTIMIZATION_LEVEL:'-O'}]) {
  test('reject incompatible settings '+JSON.stringify(override),()=>assert.throws(()=>verifyArchitecture(rows(override),'RNReanimated')));
}
test('reject missing or ambiguous target',()=>{
  assert.throws(()=>verifyArchitecture(rows(),'Other'));
  assert.throws(()=>verifyArchitecture([...rows(),...rows()],'RNReanimated'));
});
