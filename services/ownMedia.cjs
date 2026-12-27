'use strict';

// O’Saveurs: only verified partner assets and the exact previously published IDs.
// An image change upstream wins; a missing image remains missing instead of restoring a removed asset.
const MERCHANT_ID = '6afd85d73dfb3ecddcef3bf8';
const COVER_URI = 'https://afroeat-api-staging.vercel.app/api/images/6afd974a06d8b1a464e0c865';
const LOGO_URI = 'https://afroeat-api-staging.vercel.app/api/images/6afcbba8e5024185c0bd1ff0';
const COVER = require('../assets/images/osaveurs/cover.jpg');
const LOGO = require('../assets/images/osaveurs/logo.jpg');
const LOGOS = Object.freeze({
  '6b099881046072242ae8621e': { uri: 'https://framerusercontent.com/images/s6n219TjIwTu5Y3PvDhUTnK3RM.png?scale-down-to=512', source: require('../assets/images/merchant-logos/le224.png') },
  '6b099882046072242ae86236': { uri: 'https://nyalabarka.ch/images/NYALA/logoNYALAmobile.png', source: require('../assets/images/merchant-logos/nyala.png') },
  'osm-n4193564023': { uri: 'https://insideafrica.ch/wp-content/uploads/2026/04/cropped-Favicon-Inside-Africa-192x192.png', source: require('../assets/images/merchant-logos/inside-africa.png') },
  'osm-n12805691202': { uri: 'https://insideafrica.ch/wp-content/uploads/2026/04/cropped-Favicon-Inside-Africa-192x192.png', source: require('../assets/images/merchant-logos/inside-africa.png') },
  'osm-n14085991540': { uri: 'https://boucherie-afrofouta.fr/apple-touch-icon.png', source: require('../assets/images/merchant-logos/afro-fouta.png') },
});
const REJECTED_COVERS = Object.freeze({
  'osm-n4193564023': 'https://insideafrica.ch/wp-content/uploads/2026/08/BOUTIQUE-BIENNE-5.jpg',
  'osm-n12805691202': 'https://insideafrica.ch/wp-content/uploads/2026/08/BOUTIQUE-BIENNE-5.jpg',
  'osm-n14085991540': 'https://res.cloudinary.com/dgfdye7cl/image/upload/f_auto,q_auto,c_fill,g_auto,w_1200,h_630/v1779566877/pexels-peps-silvestro-180443212-15955383_rpggpg.jpg',
});
const isBundledMerchantLogo = source => source === LOGO || Object.values(LOGOS).some(row => source === row.source);
const DISH_MEDIA = Object.freeze({
  "6afc7766a255f5f626a5f519": { name: "Foufou", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ee66efd5729898f2d", source: require("../assets/images/osaveurs/foufou.jpg") },
  "6afc7766a255f5f626a5f518": { name: "Sauce oignon ou piment", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ee66efd5729898f2c", source: require("../assets/images/osaveurs/sauce-oignon-piment.jpg") },
  "6afc7766a255f5f626a5f517": { name: "Riz de tchèp", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ee66efd5729898f2b", source: require("../assets/images/osaveurs/riz-tchep.jpg") },
  "6afc7766a255f5f626a5f516": { name: "Foutou", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9de66efd5729898f2a", source: require("../assets/images/osaveurs/foutou.jpg") },
  "6afc7766a255f5f626a5f515": { name: "Igname", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9de66efd5729898f29", source: require("../assets/images/osaveurs/igname.jpg") },
  "6afc7766a255f5f626a5f514": { name: "Chikwangue", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9de66efd5729898f28", source: require("../assets/images/osaveurs/chikwangue.jpg") },
  "6afc7765a255f5f626a5f513": { name: "Riz", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9de66efd5729898f27", source: require("../assets/images/osaveurs/riz.jpg") },
  "6afc7765a255f5f626a5f512": { name: "Alloco", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ce66efd5729898f26", source: require("../assets/images/osaveurs/alloco.jpg") },
  "6afc7765a255f5f626a5f511": { name: "Attiéké", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ce66efd5729898f25", source: require("../assets/images/osaveurs/attieke.jpg") },
  "6afc7768a255f5f626a5f52c": { name: "Vodka (70 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca3e66efd5729898f3f", source: require("../assets/images/osaveurs/vodka.jpg") },
  "6afc7768a255f5f626a5f52b": { name: "Jack Daniel’s (½ bouteille)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca3e66efd5729898f3e", source: require("../assets/images/osaveurs/bourbon-demi.jpg") },
  "6afc7768a255f5f626a5f52a": { name: "Jack Daniel’s (70 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca3e66efd5729898f3d", source: require("../assets/images/osaveurs/bourbon-bouteille.jpg") },
  "6afc7768a255f5f626a5f529": { name: "Chivas (½ bouteille)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca2e66efd5729898f3c", source: require("../assets/images/osaveurs/whisky-demi.jpg") },
  "6afc7768a255f5f626a5f528": { name: "Chivas (70 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca2e66efd5729898f3b", source: require("../assets/images/osaveurs/whisky-bouteille.jpg") },
  "6afc7768a255f5f626a5f527": { name: "Champagne (75 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca2e66efd5729898f3a", source: require("../assets/images/osaveurs/champagne.jpg") },
  "6afc7767a255f5f626a5f526": { name: "Whisky (10 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca1e66efd5729898f39", source: require("../assets/images/osaveurs/whisky-verre.jpg") },
  "6afc7767a255f5f626a5f525": { name: "Desperados (33 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca1e66efd5729898f38", source: require("../assets/images/osaveurs/tequila-beer.jpg") },
  "6afc7767a255f5f626a5f524": { name: "Heineken (33 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca1e66efd5729898f37", source: require("../assets/images/osaveurs/lager.jpg") },
  "6afc7767a255f5f626a5f523": { name: "Guinness (33 cl)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca1e66efd5729898f36", source: require("../assets/images/osaveurs/stout.jpg") },
  "6afc7767a255f5f626a5f522": { name: "Top", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca0e66efd5729898f35", source: require("../assets/images/osaveurs/top.jpg") },
  "6afc7767a255f5f626a5f521": { name: "Red Bull", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca0e66efd5729898f34", source: require("../assets/images/osaveurs/energy.jpg") },
  "6afc7767a255f5f626a5f520": { name: "Jus de bissap", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca0e66efd5729898f33", source: require("../assets/images/osaveurs/jus-bissap.jpg") },
  "6afc7767a255f5f626a5f51e": { name: "Jus de gingembre", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8ca0e66efd5729898f32", source: require("../assets/images/osaveurs/jus-gingembre.jpg") },
  "6afc7767a255f5f626a5f51d": { name: "Soda (Coca, Fanta, Sprite)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9fe66efd5729898f31", source: require("../assets/images/osaveurs/sodas.jpg") },
  "6afc7766a255f5f626a5f51c": { name: "Tarte au citron", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9fe66efd5729898f30", source: require("../assets/images/osaveurs/tarte-citron.jpg") },
  "6afc7766a255f5f626a5f51b": { name: "Dèguè", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9fe66efd5729898f2f", source: require("../assets/images/osaveurs/degue.jpg") },
  "6afc7763a255f5f626a5f4fa": { name: "Ailes de poulet", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c96e66efd5729898f0e", source: require("../assets/images/osaveurs/ailes.jpg") },
  "6afc7763a255f5f626a5f4f9": { name: "Gésiers de poulet", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c95e66efd5729898f0d", source: require("../assets/images/osaveurs-official/gesiers.jpg") },
  "6afc7763a255f5f626a5f4f8": { name: "Samoussas", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c95e66efd5729898f0c", source: require("../assets/images/osaveurs-official/samoussas.jpg") },
  "6afc7762a255f5f626a5f4f7": { name: "Pastels (viande ou poisson)", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c95e66efd5729898f0b", source: require("../assets/images/osaveurs-official/pastels.jpg") },
  "6afc7764a255f5f626a5f509": { name: "Poulet braisé", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ae66efd5729898f1d", source: require("../assets/images/osaveurs-official/poulet-braise.jpg") },
  "6afc7765a255f5f626a5f510": { name: "Choukouya", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ce66efd5729898f24", source: require("../assets/images/osaveurs/choukouya.jpg") },
  "6afc7765a255f5f626a5f50f": { name: "Garba thon", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9be66efd5729898f23", source: require("../assets/images/osaveurs/garba.jpg") },
  "6afc7765a255f5f626a5f50e": { name: "Pintade braisée", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9be66efd5729898f22", source: require("../assets/images/osaveurs/pintade-braisee.jpg") },
  "6afc7765a255f5f626a5f50d": { name: "Capitaine grillé", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9be66efd5729898f21", source: require("../assets/images/osaveurs-official/capitaine-grille.jpg") },
  "6afc7765a255f5f626a5f50c": { name: "Capitaine braisé", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9be66efd5729898f20", source: require("../assets/images/osaveurs-official/capitaine-braise.jpg") },
  "6afc7765a255f5f626a5f50b": { name: "Tilapia grillé", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ae66efd5729898f1f", source: require("../assets/images/osaveurs-official/tilapia-grille.jpg") },
  "6afc7765a255f5f626a5f50a": { name: "Tilapia braisé", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ae66efd5729898f1e", source: require("../assets/images/osaveurs-official/tilapia-braise.jpg") },
  "6afc7766a255f5f626a5f51a": { name: "Menu enfant", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ee66efd5729898f2e", source: require("../assets/images/osaveurs/menu-enfant.jpg") },
  "6afc7763a255f5f626a5f4ff": { name: "Mafé poulet", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c97e66efd5729898f13", source: require("../assets/images/osaveurs-official/mafe-poulet.jpg") },
  "6afc7763a255f5f626a5f4fd": { name: "Yassa poulet", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c96e66efd5729898f11", source: require("../assets/images/osaveurs-official/yassa-poulet.jpg") },
  "6afc7763a255f5f626a5f4fb": { name: "Tchèp rouge poisson", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c96e66efd5729898f0f", source: require("../assets/images/osaveurs-official/tchep-poisson.jpg") },
  "6afc7764a255f5f626a5f501": { name: "Spaghetti rognons ou gésiers", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c98e66efd5729898f15", source: require("../assets/images/osaveurs-official/spaghetti-rognons.jpg") },
  "6afc7763a255f5f626a5f500": { name: "Mafé poisson", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c97e66efd5729898f14", source: require("../assets/images/osaveurs/mafe-poisson.jpg") },
  "6afc7763a255f5f626a5f4fe": { name: "Yassa poisson", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c97e66efd5729898f12", source: require("../assets/images/osaveurs/yassa-poisson.jpg") },
  "6afc7763a255f5f626a5f4fc": { name: "Tchèp rouge viande", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c96e66efd5729898f10", source: require("../assets/images/osaveurs-official/tchep-viande.jpg") },
  "6afc7764a255f5f626a5f508": { name: "Soupe du pêcheur", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c9ae66efd5729898f1c", source: require("../assets/images/osaveurs/soupe-pecheur.jpg") },
  "6afc7764a255f5f626a5f507": { name: "Soupe de machoiron", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c99e66efd5729898f1b", source: require("../assets/images/osaveurs/soupe-machoiron.jpg") },
  "6afc7764a255f5f626a5f506": { name: "Soupe de pintade", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c99e66efd5729898f1a", source: require("../assets/images/osaveurs-official/soupe-pintade.jpg") },
  "6afc7764a255f5f626a5f505": { name: "Soupe de tripes et pattes de veau", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c99e66efd5729898f19", source: require("../assets/images/osaveurs-official/soupe-tripes.jpg") },
  "6afc7764a255f5f626a5f504": { name: "Sauce avec riz", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c98e66efd5729898f18", source: require("../assets/images/osaveurs/sauce-riz.jpg") },
  "6afc7764a255f5f626a5f503": { name: "Sauce avec foutou", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c98e66efd5729898f17", source: require("../assets/images/osaveurs/sauce-foutou.jpg") },
  "6afc7764a255f5f626a5f502": { name: "Sauce simple", originalUri: "https://afroeat-api-staging.vercel.app/api/images/6afc8c98e66efd5729898f16", source: require("../assets/images/osaveurs-official/sauce-simple.jpg") },
});
const clean = value => typeof value === 'string' ? value.trim() : '';
const identity = value => typeof value === 'object' && value !== null ? clean(value._id || value.id) : clean(value);
const remote = uri => clean(uri) ? { uri: clean(uri) } : null;
const normalizeName = value => clean(value).normalize('NFC').toLocaleLowerCase('fr');
function merchantCoverSource(item, suppliedUri) {
  const uri = clean(suppliedUri === undefined ? (item?.coverImage || item?.image || item?.imageUrl) : suppliedUri);
  const id = identity(item);
  if (Object.prototype.hasOwnProperty.call(REJECTED_COVERS, id) && uri === REJECTED_COVERS[id]) return null;
  return id === MERCHANT_ID && uri === COVER_URI ? COVER : remote(uri);
}
function merchantLogoSource(item, suppliedUri) {
  const uri = clean(suppliedUri === undefined ? (item?.logoUrl || item?.logo) : suppliedUri);
  const id = identity(item);
  if (id === MERCHANT_ID && (uri === LOGO_URI || uri === 'https://osaveursdafrique.com/assets/logo.webp')) return LOGO;
  const known = Object.prototype.hasOwnProperty.call(LOGOS, id) && LOGOS[id];
  return known && uri === known.uri ? known.source : remote(uri);
}
function dishPhotoSource(item, restaurant) {
  const uri = clean(item?.image);
  if (item?.imageIsIllustration === false) return remote(uri);
  const dishId = identity(item?.menuItemId || item?.menuItem || item?.productId || item?._id || item?.id);
  const merchantId = identity(restaurant || item?.restaurantId || item?.restaurant);
  const known = Object.prototype.hasOwnProperty.call(DISH_MEDIA, dishId) && DISH_MEDIA[dishId];
  if (known && (!merchantId || merchantId === MERCHANT_ID) && normalizeName(item?.name) === normalizeName(known.name) && uri === known.originalUri) return known.source;
  return remote(uri);
}
module.exports = { merchantCoverSource, merchantLogoSource, isBundledMerchantLogo, dishPhotoSource };
