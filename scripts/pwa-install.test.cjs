'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');
const read = p => fs.readFileSync(path.join(root,p));
const source = read('app/+html.js').toString();
const manifest = JSON.parse(read('public/manifest.webmanifest'));
const config = JSON.parse(read('app.json'));
test('iOS standalone metadata and manifest are shared by all exported routes',()=>{
  assert.match(source, /<link rel="manifest" href="\/manifest.webmanifest"\s*\/>/);
  assert.match(source, /<meta name="apple-mobile-web-app-capable" content="yes"\s*\/>/);
  assert.match(source, /<meta name="apple-mobile-web-app-title" content="AfroEat"\s*\/>/);
  assert.match(source, /<meta name="apple-mobile-web-app-status-bar-style" content="default"\s*\/>/);
  assert.match(source, /<link rel="apple-touch-icon" href="\/icon-512.png"\s*\/>/);
  assert.equal(config.expo.web.output,'static');
});
test('manifest uses same-origin identity and start page, standalone, no private deep links',()=>{
  assert.equal(manifest.id,'/');
  assert.equal(manifest.scope,'/');
  assert.equal(manifest.start_url,'/');
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.name,'AfroEat');
  assert.equal(manifest.short_name,'AfroEat');
  assert.equal(manifest.theme_color,'#084424');
  assert.ok(!manifest.shortcuts && !manifest.share_target && !manifest.protocol_handlers);
});
test('manifest PNG icons exist, actual dimensions match; brand asset reused',()=>{
  assert.deepEqual(manifest.icons.map(i=>i.sizes), ['192x192','512x512']);
  for(const i of manifest.icons){
    assert.match(i.src,/^\/icon-(192|512)\.png$/);
    assert.equal(i.type,'image/png');
    assert.equal(i.purpose,'any');
    const b=read('public'+i.src);
    assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(b.readUInt32BE(16)+'x'+b.readUInt32BE(20),i.sizes);
  }
});
test('no service worker, cache or permissions added to shared document',()=>{
  assert.doesNotMatch(source,/serviceWorker|caches\.open|navigator\.permissions/);
  assert.ok(!fs.existsSync(path.join(root,'public','sw.js')));
});
