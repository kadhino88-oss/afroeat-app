'use strict';
const test=require('node:test');
test('actual media provenance, exact identity, safe replacement and commerce guards',()=>{
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
let next=1;
const assetIds=new Map();
require.extensions['.jpg']=require.extensions['.png']=(m,p)=>{if(!assetIds.has(p))assetIds.set(p,next++);m.exports=assetIds.get(p);};
const media=require('../services/ownMedia.cjs');
const proof=require('./fixtures/own-media-provenance.json');
const shop=proof.merchantId;
const cover='https://afroeat-api-staging.vercel.app/api/images/6afd974a06d8b1a464e0c865';
const logo='https://afroeat-api-staging.vercel.app/api/images/6afcbba8e5024185c0bd1ff0';
const asset=n=>require('../assets/images/osaveurs/'+n);
let checks=0; const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
eq(media.merchantCoverSource({_id:shop,image:cover}),asset('cover.jpg'));
eq(media.merchantCoverSource({_id:'another',image:cover}),{uri:cover});
eq(media.merchantCoverSource({_id:shop,image:'https://example.com/new.jpg'}),{uri:'https://example.com/new.jpg'});
eq(media.merchantCoverSource({_id:shop,image:''}),null);
eq(media.merchantLogoSource({_id:shop,logoUrl:logo}),asset('logo.jpg'));
eq(media.merchantLogoSource({_id:'other',logoUrl:logo}),{uri:logo});
for(const [id,name,uri] of [
 ['6b099881046072242ae8621e','le224.png','https://framerusercontent.com/images/s6n219TjIwTu5Y3PvDhUTnK3RM.png?scale-down-to=512'],
 ['6b099882046072242ae86236','nyala.png','https://nyalabarka.ch/images/NYALA/logoNYALAmobile.png'],
 ['osm-n4193564023','inside-africa.png','https://insideafrica.ch/wp-content/uploads/2026/04/cropped-Favicon-Inside-Africa-192x192.png'],
 ['osm-n12805691202','inside-africa.png','https://insideafrica.ch/wp-content/uploads/2026/04/cropped-Favicon-Inside-Africa-192x192.png'],
 ['osm-n14085991540','afro-fouta.png','https://boucherie-afrofouta.fr/apple-touch-icon.png']
]){
 const actual=media.merchantLogoSource({_id:id,logoUrl:uri});
 eq(actual,require('../assets/images/merchant-logos/'+name));
 eq(media.isBundledMerchantLogo(actual),true);
 eq(media.merchantLogoSource({_id:'unrelated',logoUrl:uri}),{uri});
 eq(media.merchantLogoSource({_id:id,logoUrl:'https://example.com/new.png'}),{uri:'https://example.com/new.png'});
}
for(const [id,uri] of [
 ['osm-n4193564023','https://insideafrica.ch/wp-content/uploads/2026/08/BOUTIQUE-BIENNE-5.jpg'],
 ['osm-n12805691202','https://insideafrica.ch/wp-content/uploads/2026/08/BOUTIQUE-BIENNE-5.jpg'],
 ['osm-n14085991540','https://res.cloudinary.com/dgfdye7cl/image/upload/f_auto,q_auto,c_fill,g_auto,w_1200,h_630/v1779566877/pexels-peps-silvestro-180443212-15955383_rpggpg.jpg']
]){
 eq(media.merchantCoverSource({_id:id,imageUrl:uri}),null);
 eq(media.merchantCoverSource({_id:id,imageUrl:'https://example.com/new.jpg'}),{uri:'https://example.com/new.jpg'});
 eq(media.merchantCoverSource({_id:'unrelated',imageUrl:uri}),{uri});
}

for(const row of proof.menu){
 const item={_id:row.id,name:row.name,image:row.originalUri,imageIsIllustration:true,restaurant:{_id:shop}};
 eq(media.dishPhotoSource(item),asset(row.media));
 eq(media.dishPhotoSource({...item,menuItemId:row.id,_id:'basket'}),asset(row.media));
 eq(media.dishPhotoSource({...item,restaurant:{_id:'another'}}),{uri:row.originalUri});
 eq(media.dishPhotoSource({...item,name:'Not this dish'}),{uri:row.originalUri});
 eq(media.dishPhotoSource({...item,image:'https://example.com/new.jpg'}),{uri:'https://example.com/new.jpg'});
 eq(media.dishPhotoSource({...item,imageIsIllustration:false}),{uri:row.originalUri});
 if(row.officialSiteSource){
   assert.match(row.officialSiteSource,/^https:\/\/osaveursdafrique\.com\//);checks++;
   const digest=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../assets/images/osaveurs',row.media))).digest('hex');
   eq(digest,row.bundledSha256);
 }
 eq(media.dishPhotoSource({...item,image:''}),null);
 eq(media.dishPhotoSource({...item,_id:'unknown'}),{uri:row.originalUri});
}
eq(media.dishPhotoSource({_id:'__proto__',name:'x',image:''}),null);
const check=(f,regex)=>{assert.match(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),regex);checks++};
check('app/index.web.js',/L’Afrique <Text style=\{styles\.heroTitleAccent\}>à votre table\.<\/Text>/);
check('app/index.web.js',/src=\{Asset\.fromModule\(HERO_IMAGE\)\.uri\}/);
check('components/OwnImage.js',/onError=\{\(\) => setFailed\(true\)\}/);
check('components/PlaceCover.js',/<CoverContent key=\{key\}/);
check('components/PlaceCover.js',/web && !imageLoaded \? <FallbackVisual/);
check('components/PlaceCover.js',/transition=\{web \? 0 : 180\}/);
check('components/PlaceCover.js',/onLoad=\{\(\) => setImageLoaded\(true\)\}/);
check('components/OwnImage.js',/transition=\{Platform.OS === 'web' \? 0 : 160\}/);
check('app/(tabs)/index.js',/const showDelivery = !isPublicListing && canOrderAtRestaurant/);
check('app/(tabs)/explore.js',/accessibilityLabel=\{t\('explore\.openRestaurant'/);
check('app/restaurant/[id].js',/filteredMenu\.some\(item => item\?\.imageIsIllustration === true\)/);
check('app/cart.js',/item\?\.imageIsIllustration === true/);
check('app/(tabs)/index.js',/dish\.imageIsIllustration === true/);
check('app/(tabs)/explore.js',/item\?\.imageIsIllustration === true/);
assert.equal(fs.readFileSync('app/index.web.js','utf8').includes('HeroVideo'),false);checks++;
assert.equal(fs.readFileSync('app/(tabs)/index.js','utf8').includes('compactCard'),false);checks++;
assert.equal(fs.readFileSync('app/(tabs)/explore.js','utf8').includes('compactCard'),false);checks++;
console.log(checks+' functional media/guard assertions passed ('+proof.menu.length+' matched dishes)');

});
