'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'), {join}=require('node:path'), vm=require('node:vm');
const read=p=>readFileSync(join(__dirname,'..',p),'utf8');
test('le panier et le récapitulatif ouvrent directement la connexion client',()=>{
 for(const f of ['app/cart.js','app/checkout.js']) assert.match(read(f),/pathname: '\/auth\/login', params: \{ role: 'client', intent: 'checkout' \}/);
});
test('le retour après connexion n’accepte que le chemin fixe du client actif',()=>{
 const login=read('app/auth/login.js');
 const start=login.indexOf('const normalizeText'), end=login.indexOf('export default function LoginScreen');
 const helper=login.slice(start,end);
 const vmCtx=vm.createContext({});
 const redirect=vm.runInContext(helper+'\ngetRedirectRouteByUser;',vmCtx);
 assert.equal(redirect({role:'client',accountStatus:'active'},true),'/checkout');
 assert.equal(redirect({role:'client',accountStatus:'pending'},true),'/explore');
 assert.equal(redirect({role:'restaurant',accountStatus:'approved'},true),'/restaurant/RestaurantDashboard');
 assert.equal(redirect({role:'admin',accountStatus:'active'},true),'/admin');
 assert.match(login,/params\?\.intent === 'checkout' && currentRole === 'client'/);
});
test('le bouton d’ajout a un nom dans les six langues et la page annonce sa langue active',()=>{
 assert.match(read('app/restaurant/[id].js'),/accessibilityRole="button"\s+accessibilityLabel=\{t\('restaurant.addItemToCart'/);
 for(const lang of ['fr','en','de','es','it','zh']){
   assert.match(JSON.parse(read('i18n/locales/'+lang+'.json')).restaurant.addItemToCart,/\{\{item\}\}/);
 }
 assert.match(read('context/LanguageContext.js'),/document\.documentElement\.lang = language/);
});
test('le panier vide invite à explorer sans promettre une commande',()=>{
 const cart=read('app/cart.js');
 const from=cart.indexOf('ListEmptyComponent={');
 const to=cart.indexOf('{safeCartItems.length > 0 && <View style={styles.footer}>',from);
 assert.ok(from>=0 && to>from);
 const empty=cart.slice(from,to);
 assert.match(empty,/t\('checkout\.emptyCart'\)/);
 assert.match(empty,/t\('checkout\.exploreRestaurants'\)/);
 assert.doesNotMatch(empty,/cart\.emptyText|handleCheckout|loginToOrder|orderButton/);
});
