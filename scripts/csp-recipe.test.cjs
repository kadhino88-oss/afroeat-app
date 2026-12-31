'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const fixture=(extra='')=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'afroeat-csp-'));
 const js=path.join(root,'_expo/static/js/web');fs.mkdirSync(js,{recursive:true});fs.writeFileSync(path.join(js,'entry-fixture.js'),'/* fixture */');fs.writeFileSync(path.join(root,'other.js'),'/* fixture */');
 fs.writeFileSync(path.join(root,'index.html'),'<html><head></head><body><script>globalThis.__EXPO_ROUTER_HYDRATE__=true;</script><script src="/_expo/static/js/web/entry-fixture.js"></script>'+extra+'</body></html>');
 return root;
};
const run=root=>spawnSync('python3',['scripts/csp-recipe.py',root],{encoding:'utf8'});
test('pinned hydration hash + local chunk accepted; script policy never allows unsafe-inline/eval',()=>{
 const root=fixture();try{
  const r=run(root);assert.equal(r.status,0,r.stderr);
  const result=JSON.parse(r.stdout);assert.deepEqual(result.errors,[]);
  const scripts=result.policy.split('; ').find(f=>f.startsWith('script-src '));
  assert.doesNotMatch(scripts,/unsafe-inline|unsafe-eval/);
  assert.match(scripts,/67fhrP0\+BkBqmgGGXTtgiVO\/9EQs3QruYNU\/7fnRkI8=/);
  assert.ok(result.policy.includes("script-src-attr 'none'"));
  assert.ok(result.policy.includes('https://afroeat-api-staging.vercel.app'));
  assert.ok(!result.policy.includes('https://*.vercel.app'));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('unknown inline scripts, events, javascript URLs, remote and missing chunks fail closed',()=>{
 for(const bad of ['<script>globalThis.fixture=true;</script>','<img src=x onerror="fixture()">','<a href="javascript:fixture()">x</a>','<a href="java&#10;script:fixture()">x</a>','<script src="https://example.invalid/x.js"></script>','<script src="/_expo/static/js/web/missing.js"></script>','<script src="/_expo/static/js/web/../../../../other.js"></script>']){
  const root=fixture(bad);try{const r=run(root);assert.equal(r.status,1,bad);assert.ok(JSON.parse(r.stdout).errors.length);}finally{fs.rmSync(root,{recursive:true,force:true});}
 }
});
test('CSP recipe cannot overwrite production config and no strict policy is silently enabled',()=>{
 const base=JSON.parse(fs.readFileSync('vercel.json','utf8'));
 const enforced=base.headers.flatMap(r=>r.headers).find(h=>h.key==='Content-Security-Policy');
 assert.doesNotMatch(enforced.value,/script-src/);
 const root=fixture();try{
  const dst=path.join(root,'vercel-candidate.json');
  const result=spawnSync('python3',['scripts/csp-recipe.py',root,'--candidate-config',dst],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const candidate=JSON.parse(fs.readFileSync(dst,'utf8'));
  assert.equal(candidate.headers.flatMap(r=>r.headers).find(h=>h.key==='Content-Security-Policy').value,JSON.parse(result.stdout).policy);
  assert.deepEqual(candidate.git,base.git);
  const forbidden=spawnSync('python3',['scripts/csp-recipe.py',root,'--candidate-config','vercel.json'],{encoding:'utf8'});
  assert.notEqual(forbidden.status,0);
  assert.deepEqual(JSON.parse(fs.readFileSync('vercel.json','utf8')),base);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
