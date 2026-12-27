'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'explore.js'), 'utf8');
const start = source.indexOf('  // Épiceries, boissons et boutiques');
const end = source.indexOf('  useEffect(() => {\n    if (redirectPath) return undefined;\n    const categoryTimer', start);
assert.ok(start >= 0 && end > start);
const render = new Function('activeFilter', 'useState', 'useRef', 'useCallback', 'searchRestaurants', 'getAllRestaurants', 'tokenRef', 'extractRestaurantsFromResponse', 'normalizeRestaurant', 'africanCatalogEligibility', source.slice(start,end)+'\nreturn {loadCategoryRestaurants,categoryRestaurants};');
const deferred = () => {let resolve, reject; const promise = new Promise((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject};};
function harness(search, fallback = async () => []) {
  let state = null; const ref = {current:0};
  const view = filter => render(filter,()=>[state,v=>{state=v}],()=>ref,fn=>fn,search,fallback,{current:null},v=>v,v=>v,{isAfricanPlace:()=>true});
  return {view, invalidate:()=>{ref.current+=1;}};
}
test('a slow empty grocery response does not replace the All results', async()=>{
  const d=deferred(), h=harness(()=>d.promise);
  const previous=h.view('Épicerie').loadCategoryRestaurants();
  await h.view('Tous').loadCategoryRestaurants();
  d.resolve([]); await previous;
  assert.equal(h.view('Tous').categoryRestaurants,null);
  assert.equal(h.view('Épicerie').categoryRestaurants,null);
});
test('new category wins even if earlier request resolves later; no stale data on switch', async()=>{
  const a=deferred(),b=deferred();const h=harness(({businessType})=>businessType==='grocery'?a.promise:b.promise);
  const older=h.view('Épicerie').loadCategoryRestaurants();
  const newer=h.view('Boutique').loadCategoryRestaurants();
  b.resolve([{_id:'new-shop'}]);await newer;
  assert.equal(h.view('Épicerie').categoryRestaurants,null);
  a.resolve([{_id:'old-grocery'}]);await older;
  assert.deepEqual(h.view('Boutique').categoryRestaurants,[{_id:'new-shop'}]);
  assert.equal(h.view('Épicerie').categoryRestaurants,null);
});
test('obsolete rejected request does not start global fallback or overwrite selection', async()=>{
  let fallbackCalls=0; const a=deferred(),b=deferred();const h=harness(({businessType})=>businessType==='grocery'?a.promise:b.promise,async()=>{fallbackCalls++;return []});
  const older=h.view('Épicerie').loadCategoryRestaurants();
  const newer=h.view('Boissons').loadCategoryRestaurants();
  b.resolve([{_id:'drink'}]);await newer;
  a.reject(Error('old'));await older;
  assert.equal(fallbackCalls,0);
  assert.deepEqual(h.view('Boissons').categoryRestaurants,[{_id:'drink'}]);
});
test('cleanup invalidates in-flight requests; active-category fallback still works',async()=>{
  const d=deferred();const h=harness(()=>d.promise);
  const pending=h.view('Épicerie').loadCategoryRestaurants();h.invalidate();d.resolve([{_id:'old'}]);await pending;
  assert.equal(h.view('Épicerie').categoryRestaurants,null);
  const active=harness(async()=>{throw Error('search')},async()=>[{_id:'fallback'}]);
  await active.view('Épicerie').loadCategoryRestaurants();
  assert.deepEqual(active.view('Épicerie').categoryRestaurants,[{_id:'fallback'}]);
  assert.match(source,/clearTimeout\(categoryTimer\);\s*categoryRestaurantsRequestId\.current \+= 1;/);
});
