const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { rootSafeAreaEdges } = require('../services/nativeSafeArea.cjs');
test('auth routes reserve top, sides and gesture navigation bottom', () => {
  for (const route of ['/auth','/auth/role','/auth/login','/auth/register-client','/auth/pending-approval'])
    assert.deepEqual(rootSafeAreaEdges(route), ['top','left','right','bottom']);
});
test('tab/root and other workspaces retain their own bottom navigation', () => {
  for (const route of ['/', '/explore','/orders','/profile','/restaurant/RestaurantDashboard','/livraison','/admin','/authentication',null])
    assert.deepEqual(rootSafeAreaEdges(route), ['top','left','right']);
});
test('native guard wraps TEST banner and navigation, web keeps View', () => {
  const source = fs.readFileSync(path.join(__dirname,'../app/_layout.js'),'utf8');
  assert.match(source, /Platform\.OS === 'web' \? View : SafeAreaView/);
  assert.match(source, /Platform\.OS === 'web' \? \{\} : \{ edges: nativeSafeArea\.rootSafeAreaEdges\(pathname\) \}/);
  assert.match(source, /<RootContainer style=\{styles\.webRoot\} \{\.\.\.nativeInsets\}>[\s\S]*MODE TEST[\s\S]*<Stack[\s\S]*<\/RootContainer>/);
});
