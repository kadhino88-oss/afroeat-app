'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {applyPreviewNoIndex}=require('./prepare-web-dist.cjs');
test('preview export is noindex on every HTML route and has no test sitemap, production unchanged',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'afroeat-noindex-'));
 try {
  fs.mkdirSync(path.join(dir,'nested'));
  const original='<html><head><meta name="robots" content="index, follow"/></head><body>Test</body></html>';
  fs.writeFileSync(path.join(dir,'index.html'),original);
  fs.writeFileSync(path.join(dir,'nested','test.html'),'<html><head></head></html>');
  fs.writeFileSync(path.join(dir,'robots.txt'),'Allow: /');
  fs.writeFileSync(path.join(dir,'sitemap.xml'),'<urlset/>');
  assert.equal(applyPreviewNoIndex(dir,{EXPO_PUBLIC_APP_ENV:'production'}),0);
  assert.equal(fs.readFileSync(path.join(dir,'index.html'),'utf8'),original);
  assert.equal(applyPreviewNoIndex(dir,{EXPO_PUBLIC_APP_ENV:'preview'}),2);
  for(const f of ['index.html','nested/test.html']){
   const html=fs.readFileSync(path.join(dir,f),'utf8');
   assert.equal((html.match(/name="robots"/g)||[]).length,1);
   assert.match(html,/content="noindex, nofollow"/);
  }
  assert.match(fs.readFileSync(path.join(dir,'robots.txt'),'utf8'),/^Disallow: \/$/m);
  assert.equal(fs.existsSync(path.join(dir,'sitemap.xml')),false);
 } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
