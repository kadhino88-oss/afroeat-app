'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs');
const {createNearbyRequestCoordinator}=require('../services/nearbyRequestCoordinator.cjs');
const source=fs.readFileSync('app/(tabs)/explore.js','utf8');
const part=(a,b)=>{const s=source.indexOf(a),e=source.indexOf(b,s);assert.ok(s>=0&&e>s);return source.slice(s,e)};
const bind=(section,deps,result)=>new Function(...Object.keys(deps),section+'\nreturn '+result)(...Object.values(deps));
const normalize=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const center={latitude:46,longitude:6};
const partners=[
 {_id:'near-grocery',businessType:'grocery',latitude:46.02,longitude:6,name:'Shop nearby'},
 {_id:'far-grocery',businessType:'grocery',latitude:46.25,longitude:6,name:'Far grocery'},
 {_id:'near-drinks',businessType:'drinks',latitude:46.01,longitude:6,name:'Soft drinks'},
 {_id:'near-shop',businessType:'shop',latitude:46.01,longitude:6,name:'Boutique'},
 {_id:'near-restaurant',businessType:'restaurant',latitude:46.01,longitude:6,name:'Restaurant grocery snacks'},
 {_id:'legacy',latitude:46.01,longitude:6,name:'Market legacy'},
 {_id:'no-gps',businessType:'grocery',latitude:null,longitude:null,name:'Unknown'}];
function km(a,b){const r=Math.PI/180;const x=Math.sin((a.latitude-b.latitude)*r/2)**2+Math.cos(a.latitude*r)*Math.cos(b.latitude*r)*Math.sin((a.longitude-b.longitude)*r/2)**2;return 6371*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x))}
const nearby=(latitude,longitude,maxDistance)=>partners.filter(p=>Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&km(p,{latitude,longitude})<=maxDistance).map(p=>({...p,distanceKm:km(p,{latitude,longitude})}));
const isDirectory=p=>String(p.id??'').startsWith('directory');
const ids=items=>items.map(p=>p._id||p.id).sort();
const publicNearby=[{id:'directory-grocery',category:'african-grocery',latitude:46.01,longitude:6,cuisine:'Épicerie'}];
async function render(restaurants,publicPlaces,filter,{partnersOnly=false}={}) {
 const {mergeCatalogPlaces}=await import('../services/catalogIdentity.js');
 const deps={useMemo:fn=>fn(),mergeCatalogPlaces,restaurants,publicPlaces,normalizeSearch:normalize,activeFilter:filter,query:'',t:k=>k,openOnly:false,partnersOnly,commerceStatus:'closed',isPublicDirectoryPlace:isDirectory,matchesAfricanPlaceSearch:()=>true,cuisineFilters:{isCountryCuisineFilter:()=>false},AFRICAN_CUISINE_FILTERS:[],matchesExtendedFilter:(filter,item)=>filter==='epicerie'&&normalize(item.name).includes('market')||filter==='epicerie'&&normalize(item.name).includes('grocery'),canOrderAtRestaurant:()=>false,clampRating:x=>x??0};
 return bind(part('  const directoryItems = useMemo(', '  const matchingDishes = useMemo('),deps,'filteredRestaurants');
}
test('5→50km category follows exact nearby catalog; typed grocery never confused with restaurant; public listing retained',async()=>{
 assert.deepEqual(ids(await render(nearby(46,6,5),publicNearby,'Épicerie')),['directory-grocery','legacy','near-grocery']);
 assert.deepEqual(ids(await render(nearby(46,6,50),publicNearby,'Épicerie')),['directory-grocery','far-grocery','legacy','near-grocery']);
 assert.deepEqual(ids(await render(nearby(46,6,50),publicNearby,'Boissons')),['near-drinks']);
 assert.deepEqual(ids(await render(nearby(46,6,50),publicNearby,'Boutique')),['near-shop']);
 assert.deepEqual(ids(await render(nearby(46,6,5),publicNearby,'Épicerie',{partnersOnly:true})),['legacy','near-grocery']);
 assert.doesNotMatch(source,/searchRestaurants|getAllRestaurants|categoryRestaurant/);
});
test('category changes while newer radius pending remain scoped to visible old snapshot; later uses current filter, never global fallback',async()=>{
 const c=createNearbyRequestCoordinator();let restaurants=nearby(46,6,5), release;
 const pending=new Promise(resolve=>{release=resolve;});
 const p=c.schedule(async({isCurrent})=>{await pending;if(isCurrent())restaurants=nearby(46,6,50);},{immediate:true});
 assert.deepEqual(ids(await render(restaurants,publicNearby,'Épicerie')),['directory-grocery','legacy','near-grocery']);
 assert.deepEqual(ids(await render(restaurants,publicNearby,'Boissons')),['near-drinks']);
 release();await p;
 assert.deepEqual(ids(await render(restaurants,publicNearby,'Boissons')),['near-drinks']);
 assert.deepEqual(ids(await render(restaurants,publicNearby,'Épicerie')),['directory-grocery','far-grocery','legacy','near-grocery']);
 assert.deepEqual(ids(await render([],publicNearby,'Épicerie')),['directory-grocery']);
});
test('actual GPS resolution uses explicit default-area coordinates when GPS denied or unavailable; never treats unknown locations as nearby',async()=>{
 const resolve=Location=>bind(part('const resolveNearbyCoordinates =','/**\n * =========================================================\n * CONSTANTES'),{Location,withTimeout:v=>v,DEFAULT_NEARBY_CENTER:center,console:{log:()=>{}}},'resolveNearbyCoordinates');
 for (const location of [{getForegroundPermissionsAsync:async()=>({status:'denied'})},{getForegroundPermissionsAsync:async()=>({status:'granted'}),getCurrentPositionAsync:async()=>({coords:{latitude:null,longitude:null}}),Accuracy:{Balanced:1}}]){
  const result=await resolve(location)();assert.deepEqual(result.coordinates,center);assert.equal(result.usingDefaultArea,true);
  assert.deepEqual(ids(await render(nearby(result.coordinates.latitude,result.coordinates.longitude,5),publicNearby,'Épicerie')),['directory-grocery','legacy','near-grocery']);
 }
 const granted=await resolve({getForegroundPermissionsAsync:async()=>({status:'granted'}),getCurrentPositionAsync:async()=>({coords:{latitude:46.25,longitude:6}}),Accuracy:{Balanced:1}})();
 assert.equal(granted.usingDefaultArea,false);
 assert.deepEqual(ids(await render(nearby(granted.coordinates.latitude,granted.coordinates.longitude,5),[],'Épicerie')),['far-grocery']);
 assert.match(source,/usingDefaultArea \? 'explore.defaultAreaNotice'/);
});
test('actual nearby partner request uses selected radius and clears prior partners on failed radius transition; no all-catalog fallback',async()=>{
 let calls=[], displayed=nearby(46,6,5),fail=false;
 const deps={useCallback:f=>f,restaurantsRequestId:{current:0},getNearbyRestaurants:async({latitude,longitude,maxDistance,signal})=>{calls.push([latitude,longitude,maxDistance]);assert.ok(signal);if(fail)throw Error('offline');return nearby(latitude,longitude,maxDistance)},tokenRef:{current:null},extractRestaurantsFromResponse:x=>x,normalizeRestaurant:x=>x,africanCatalogEligibility:{isAfricanPlace:()=>true},setRestaurants:x=>{displayed=x},setLoading:()=>{},setErrorMessage:()=>{},normalizeText:x=>x};
 const load=bind(part('  const loadRestaurants =','  const requestNearby ='),deps,'loadRestaurants');
 const signal=new AbortController().signal;
 const commit=await load(50,{coordinates:center},signal,true);
 assert.ok(!ids(displayed).includes('far-grocery'));commit();assert.ok(ids(displayed).includes('far-grocery'));
 fail=true;const clear=await load(5,{coordinates:center},signal,true);
 assert.ok(ids(displayed).includes('far-grocery'));clear();assert.deepEqual(displayed,[]);
 displayed=nearby(46,6,50);
 await load(50,{coordinates:center},signal,false);assert.deepEqual(displayed,[]);
 assert.deepEqual(calls,[[46,6,50],[46,6,5],[46,6,50]]);
});
test('same-radius GPS→default-area refresh holds old origin label until paired completion; a failed active result cannot masquerade as fallback-area partners',async()=>{
 const coordinator=createNearbyRequestCoordinator(), selectedDistanceRef={current:5}, resultsRadiusRef={current:5}, radiusWriteRef={current:Promise.resolve()};
 const newArea={coordinates:{latitude:46,longitude:6},permissionGranted:false,usingDefaultArea:true};
 let partner=['old-GPS-partner'], directory=['old-GPS-directory'], usingDefault=false,permissionNeeded=false, shownRadius=5, updating=false, releasePartners,releasePlaces;
 const pendingPartners=new Promise(resolve=>{releasePartners=resolve}), pendingPlaces=new Promise(resolve=>{releasePlaces=resolve});
 let requests=0;const noop=()=>{};
 const deps={useCallback:f=>f,restaurantsRequestId:{current:0},publicPlacesRequestId:{current:0},setErrorMessage:noop,setPublicPlacesProblem:noop,setRadiusUpdating:v=>{updating=v},setRefreshing:noop,setPublicPlacesLoading:noop,nearbyCoordinator:{current:coordinator},normalizeNearbyRadius:x=>x,loadNearbyRadius:async()=>5,selectedDistanceRef,setSelectedDistance:noop,radiusWriteRef,saveNearbyRadius:async()=>{},resultsRadiusRef,setResultsRadius:v=>{shownRadius=v},setLoading:noop,coordinatesCache:{current:async()=>newArea},setNeedsLocationPermission:v=>{permissionNeeded=v},setUsingDefaultArea:v=>{usingDefault=v},loadRestaurants:async(radius,area,signal,defer)=>{assert.equal(radius,5);assert.equal(area,newArea);assert.equal(defer,true);requests++;await pendingPartners;return()=>{partner=[]}},loadPublicPlaces:async(radius,area,signal,defer)=>{assert.equal(defer,true);requests++;await pendingPlaces;return()=>{directory=['default-area-directory']}}};
 const request=bind(part('  const requestNearby =','  useEffect(() => {\n    if (redirectPath) return undefined;\n\n    const coordinator'),deps,'requestNearby');
 const p=request(5,{isRefresh:true,persist:true});await new Promise(resolve=>setImmediate(resolve));assert.equal(requests,2);assert.equal(updating,true);
 assert.equal(usingDefault,false);assert.equal(permissionNeeded,false);assert.deepEqual(partner,['old-GPS-partner']);
 releasePartners();await new Promise(resolve=>setImmediate(resolve));assert.equal(usingDefault,false);assert.deepEqual(partner,['old-GPS-partner']);
 releasePlaces();assert.equal(await p,true);assert.equal(usingDefault,true);assert.equal(permissionNeeded,true);assert.deepEqual(partner,[]);assert.deepEqual(directory,['default-area-directory']);assert.equal(shownRadius,5);assert.equal(updating,false);
 assert.match(source,/distance: radiusUpdating && resultsRadius !== null \? resultsRadius : selectedDistance/);
});
