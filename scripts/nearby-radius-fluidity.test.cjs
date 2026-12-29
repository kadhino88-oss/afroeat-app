'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {createNearbyRequestCoordinator,createNearbyCoordinateCache}=require('../services/nearbyRequestCoordinator.cjs');
const {createTransport}=require('../services/webSessionTransport.cjs');
const {createGateway,getConfig}=require('../server/webSessionGateway.cjs');
const {createAbortScope}=require('../services/requestAbortScope.cjs');
const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return{promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixtureClock(){let count=0;const timers=new Map();return {timers,setTimer:cb=>{timers.set(++count,cb);return count;},clearTimer:id=>timers.delete(id),flush:async()=>{const tasks=[...timers.values()];timers.clear();await Promise.all(tasks.map(fn=>fn()));}};}

test('five rapid radius taps settle once: 3 initial GET instead of 15, no intermediate persistence',async()=>{
 const clock=fixtureClock(), coordinator=createNearbyRequestCoordinator(clock), requested=[], persisted=[];
 const taps=[5,20,30,50,100];const promises=taps.map(radius=>coordinator.schedule(async({signal,isCurrent})=>{
  assert.equal(signal.aborted,false);if(!isCurrent())return;persisted.push(radius);
  for(const endpoint of ['partner','places','groceries'])requested.push({endpoint,radius});
 }));
 assert.equal(requested.length,0);assert.equal(clock.timers.size,1);await clock.flush();
 assert.deepEqual(await Promise.all(promises),[false,false,false,false,true]);assert.deepEqual(persisted,[100]);assert.equal(requested.length,3);assert.ok(requested.every(r=>r.radius===100));
});
test('in-flight old radius is aborted synchronously; late response cannot commit',async()=>{
 const coordinator=createNearbyRequestCoordinator(),oldResult=deferred(),commits=[];let oldSignal;
 const a=coordinator.schedule(async({signal,isCurrent})=>{oldSignal=signal;await oldResult.promise;if(isCurrent())commits.push(5);},{immediate:true});
 const b=coordinator.schedule(async({isCurrent})=>{if(isCurrent())commits.push(100);},{immediate:true});
 assert.equal(oldSignal.aborted,true);assert.equal(await a,false);assert.equal(await b,true);oldResult.resolve();await tick();assert.deepEqual(commits,[100]);
});
test('unmount cancels pending timer and active generation, no stale response',async()=>{
 const clock=fixtureClock(),c=createNearbyRequestCoordinator(clock);let calls=0;const p=c.schedule(()=>calls++);c.cancel();await clock.flush();assert.equal(await p,false);assert.equal(calls,0);
 const d=deferred();let signal;const q=c.schedule(async x=>{signal=x.signal;await d.promise;if(x.isCurrent())calls++;},{immediate:true});c.cancel();assert.equal(signal.aborted,true);assert.equal(await q,false);d.resolve();await tick();assert.equal(calls,0);
});
test('radius-only reuse caches GPS for 30s; explicit refresh and expired fixes are fresh',async()=>{
 let clock=0,calls=0;const coord=createNearbyCoordinateCache(async()=>({latitude:46.2,longitude:6.1,version:++calls}),{now:()=>clock});
 assert.equal((await coord()).version,1);assert.equal((await coord(true)).version,1);clock=29_999;assert.equal((await coord(true)).version,1);
 clock=30_000;const [a,b]=await Promise.all([coord(true),coord(true)]);assert.equal(a.version,2);assert.equal(b.version,2);assert.equal((await coord(false)).version,3);
});
test('actual Explore requestNearby closure holds previous cards until paired response and commits only latest radius',async()=>{
 const source=fs.readFileSync('app/(tabs)/explore.js','utf8');const section=source.slice(source.indexOf('  const requestNearby ='),source.indexOf('  useEffect(() => {\n    if (redirectPath) return undefined;\n\n    const coordinator'));
 const clock=fixtureClock(),coordinator=createNearbyRequestCoordinator(clock),selectedDistanceRef={current:10},resultsRadiusRef={current:10},radiusWriteRef={current:Promise.resolve()};
 let cards=['old-partner','old-public'],shownRadius=10,updating=false,selection=10,persists=[];
 const partner=deferred(),places=deferred();let captured=[];
 const setter=()=>{};
 const deps={useCallback:fn=>fn,restaurantsRequestId:{current:0},publicPlacesRequestId:{current:0},setErrorMessage:setter,setPublicPlacesProblem:setter,setRadiusUpdating:v=>updating=v,setRefreshing:setter,setPublicPlacesLoading:setter,nearbyCoordinator:{current:coordinator},normalizeNearbyRadius:x=>x,loadNearbyRadius:async()=>10,selectedDistanceRef,setSelectedDistance:v=>selection=v,persist:false,radiusWriteRef,saveNearbyRadius:async r=>persists.push(r),resultsRadiusRef,setResultsRadius:v=>shownRadius=v,setLoading:setter,coordinatesCache:{current:async()=>({coordinates:{latitude:46.2,longitude:6.1},permissionGranted:true})},setNeedsLocationPermission:setter,setUsingDefaultArea:setter,loadRestaurants:async(r,ctx,signal,deferCommit)=>{captured.push({r,signal,deferCommit});await partner.promise;return()=>{cards[0]='new-partner';}},loadPublicPlaces:async(r,ctx,signal,deferCommit)=>{captured.push({r,signal,deferCommit});await places.promise;return()=>{cards[1]='new-public';}}};
 const bind=new Function(...Object.keys(deps),section+'\nreturn requestNearby;');const request=bind(...Object.values(deps));
 const old=request(20,{debounce:true,persist:true});const latest=request(50,{debounce:true,persist:true});assert.equal(await old,false);assert.equal(updating,true);assert.deepEqual(cards,['old-partner','old-public']);
 const flush=clock.flush();await tick();assert.equal(selection,50);assert.equal(shownRadius,10);assert.equal(captured.length,2);assert.ok(captured.every(x=>x.r===50&&x.deferCommit));
 partner.resolve();await tick();assert.equal(shownRadius,10);assert.deepEqual(cards,['old-partner','old-public']);
 places.resolve();await flush;assert.equal(await latest,true);assert.deepEqual(cards,['new-partner','new-public']);assert.equal(shownRadius,50);assert.equal(updating,false);assert.deepEqual(persists,[50]);
});
test('actual adaptive service aborts obsolete expansion and keeps full selected-radius stepping when active',async()=>{
 const babel=require('@babel/core');const source=fs.readFileSync('services/placeService.js','utf8');
 const compiled=babel.transformSync(source,{babelrc:false,configFile:false,plugins:['@babel/plugin-transform-modules-commonjs']}).code;
 function bind(apiGet){const mod={exports:{}};const req=name=>({'./apiClient':{apiGet},'./africanCatalogEligibility.cjs':{isQuarantinedDirectoryPlace:()=>false},'../constants/api':{API_ENDPOINTS:{places:{nearby:({radius})=>'p'+radius,groceriesNearby:({radius})=>'g'+radius}}},'./nearbySearchSettings':{NEARBY_RADIUS_OPTIONS:[5,10,20,30,50,100]},'./requestAbortScope.cjs':require('../services/requestAbortScope.cjs')})[name];new Function('require','module','exports',compiled)(req,mod,mod.exports);return mod.exports;}
 const c=new AbortController(),shown=deferred(),calls=[];const aborted=bind(async(endpoint,token,opts)=>{calls.push({endpoint,opts});await shown.promise;return {restaurants:[],groceries:[]};});
 const p=aborted.getNearbyPlacesAdaptive({latitude:46.2,longitude:6.1,radius:5,signal:c.signal});await tick();assert.equal(calls.length,2);c.abort();shown.resolve();await assert.rejects(p,{code:'REQUEST_CANCELLED'});assert.equal(calls.length,2);assert.ok(calls.every(x=>x.opts.signal===c.signal));
 const steps=[];const active=bind(async(endpoint)=>{steps.push(endpoint);return endpoint==='p20'?{restaurants:Array.from({length:10},(_,i)=>({id:String(i)}))}:{restaurants:[],groceries:[]};});const result=await active.getNearbyPlacesAdaptive({latitude:46.2,longitude:6.1,radius:5});assert.equal(result.effectiveRadius,20);assert.equal(result.expanded,true);assert.deepEqual(steps,['p5','g5','p10','g10','p20','g20']);
});
test('web transport cancels actual fetch, does not retry or mark an unavailable session',async()=>{
 let calls=0,captured;const c=new AbortController();const t=createTransport({fetcher:async(url,opts)=>{calls++;captured=opts.signal;return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true}));}});
 const pending=t.request('GET','/places/nearby?radius=10',{signal:c.signal});await tick();c.abort();await assert.rejects(pending,{code:'REQUEST_CANCELLED'});assert.equal(captured.aborted,true);assert.equal(calls,1);assert.equal(t.token(),null);
 const scope=createAbortScope(10_000);scope.clear();assert.equal(scope.signal.aborted,false);
});
test('BFF public GET forwards the incoming request cancellation to fixed upstream',async()=>{
 const config=getConfig({AFROEAT_BFF_MODE:'TEST',AFROEAT_BFF_SITE_ORIGIN:'https://afroeat-app-recipe.vercel.app'});const c=new AbortController();let upstream;
 const gateway=createGateway({config,fetchUpstream:async(url,opts)=>{upstream=opts.signal;assert.match(url,/^https:\/\/afroeat-api-test\.vercel\.app\/api\//);return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true}));}});
 const pending=gateway(new Request(config.origin+'/api/web-session?route=%2Fplaces%2Fnearby',{headers:{'X-Afroeat-Web':'1'},signal:c.signal}));await tick();c.abort();await pending;assert.equal(upstream.aborted,true);
});
test('radius toolbar wraps at small widths, retains 44px touch target, stable IDs and static row wrapper',()=>{
 const src=fs.readFileSync('app/(tabs)/explore.js','utf8');assert.match(src,/distanceOptions:\s*\{[^}]*flexWrap: 'wrap'/);assert.match(src,/distanceChip:\s*\{[^}]*minHeight: 44/);assert.match(src,/distanceSection:\s*\{[^}]*flexDirection: 'column'/);
 assert.match(src,/keyExtractor=\{\(item\) => String\(item\._id \|\| item\.id\)\}/);const grid=src.slice(src.indexOf('const renderGridItem'),src.indexOf('SAFE REDIRECT AFTER ALL HOOKS'));assert.doesNotMatch(grid,/FadeInView/);
 assert.match(src,/radiusUpdatingPrevious', \{km:resultsRadius\}/);
});
