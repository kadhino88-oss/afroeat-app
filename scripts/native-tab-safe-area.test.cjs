const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {rootSafeAreaEdges}=require('../services/nativeSafeArea.cjs');
const source=fs.readFileSync(path.join(__dirname,'../app/(tabs)/_layout.js'),'utf8');
test('native tabs delegate height and bottom padding to React Navigation safe insets',()=>{
  const tabBar=source.match(/\n  tabBar: \{([\s\S]*?)\n  \},/);
  assert.ok(tabBar,'tab bar style exists');
  assert.doesNotMatch(tabBar[1],/^ {4}height\s*:/m);
  assert.doesNotMatch(tabBar[1],/^ {4}paddingBottom\s*:/m);
  assert.match(tabBar[1],/backgroundColor: '#FFFFFF'/);
  assert.match(tabBar[1],/paddingTop: 8/);
});
test('root only consumes bottom inset on auth; tab navigator owns its bottom',()=>{
  for(const p of ['/','/explore','/orders','/profile'])assert.ok(!rootSafeAreaEdges(p).includes('bottom'));
  assert.ok(rootSafeAreaEdges('/auth/login').includes('bottom'));
});
test('web tab layout unchanged; native styling still applies only on mobile',()=>{
  assert.match(source,/tabBarStyle: Platform\.OS === 'web' \? \{ display: 'none' \} : styles\.tabBar/);
});
