'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),babel=require('@babel/core');
const policy=require('../services/commercialActivationUI.cjs');
const id='a'.repeat(24), token='web-ui:synthetic-ui-capability';
const NOW=Date.now(), DATE=new Date(NOW-1000).toISOString();
const restaurant={_id:id,commercialActivationState:'not_activated',commercialActivatedAt:null,isActive:true,isOpen:true,businessType:'restaurant',owner:{role:'restaurant',accountStatus:'active',isIdentityVerified:true,isWorkAuthorized:true}};
const admin={role:'admin',accountStatus:'active'};
const allowed={hostname:'afroeat-admin.vercel.app',isAuthenticated:true,user:admin,token,restaurantId:id};
const mfa={success:true,enabled:true,available:true};
test('explicit states, strict UTC response, 30-day expiry, no action without verified admin session and MFA',()=>{
 assert.equal(policy.mayUseCommercialActivation(allowed),true);
 for(const patch of [{hostname:'afroeat-app.vercel.app'},{hostname:'afroeat-admin.vercel.app.evil.invalid'},{isAuthenticated:false},{user:{role:'restaurant',accountStatus:'active'}},{user:{role:'admin',accountStatus:'approved'}},{token:'native-bearer'},{restaurantId:'bad'}])assert.equal(policy.mayUseCommercialActivation({...allowed,...patch}),false);
 const first=policy.activationPresentation({...restaurant,commercialActivationState:'activated',commercialActivatedAt:DATE},NOW);
 assert.equal(first.state,'activated');assert.equal(Date.parse(first.expiry)-Date.parse(DATE),30*86400000);
 assert.equal(policy.activationPresentation({commercialActivationState:'activated',commercialActivatedAt:new Date(NOW-30*86400000).toISOString()},NOW).introductory,false);
 for(const value of [{},{commercialActivationState:'activated',commercialActivatedAt:true},{commercialActivationState:'activated',commercialActivatedAt:new Date(NOW+1).toISOString()},{commercialActivationState:'not_activated',commercialActivatedAt:DATE},{commercialActivationState:'invalid'}])assert.equal(policy.activationPresentation(value,NOW).state,'invalid');
 const context={allowed:true,mfa,restaurant,presentation:{state:'not_activated'},confirming:true,code:'123456',busy:false,uncertain:false};
 assert.equal(policy.maySubmitActivation(context),true);
 for(const patch of [{allowed:false},{mfa:null},{mfa:{...mfa,enabled:false}},{mfa:{...mfa,available:false}},{restaurant:{...restaurant,isActive:false}},{restaurant:{...restaurant,isOpen:false}},{restaurant:{...restaurant,owner:{...restaurant.owner,isIdentityVerified:false}}},{presentation:{state:'activated'}},{confirming:false},{code:'12345'},{busy:true},{uncertain:true}])assert.equal(policy.maySubmitActivation({...context,...patch}),false);
 assert.deepEqual(policy.activationPayload('123456'),{confirm:'ACTIVATE_COMMERCIAL',code:'123456'});
 assert.throws(()=>policy.activationPayload('abc'));assert.throws(()=>policy.acceptedActivationResponse({success:true,commercialActivatedAt:DATE},NOW));
 assert.deepEqual(policy.acceptedActivationResponse({success:true,created:true,commercialActivatedAt:DATE},NOW),{date:DATE,created:true});
 assert.equal(policy.activationFailure({status:409,code:'ACTIVATION_HISTORY_REVIEW_REQUIRED'}).uncertain,false);
 assert.equal(policy.activationFailure({status:503,code:'ACTIVATION_TEMPORARILY_UNAVAILABLE'}).uncertain,true);
});
function harness({host=allowed.hostname,mfaResult=mfa,activation=async()=>({success:true,created:true,commercialActivatedAt:DATE}),reload=async()=>restaurant}={}){
 const src=fs.readFileSync(path.join(__dirname,'../components/admin/CommercialActivationCard.js'),'utf8');
 const code=babel.transformSync(src,{configFile:false,babelrc:false,plugins:['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs']}).code;
 let states=[],refs=[],effects=[],pending=[],si=0,ri=0,ei=0,calls=[],changes=[],mfaCalls=0,childKey=null;
 const react={Fragment:'Fragment',createElement:(type,props,...children)=>({type,props:props||{},children}),
  useState:init=>{const i=si++;if(!(i in states))states[i]=init;return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v;}];},
  useRef:first=>{const i=ri++;if(!(i in refs))refs[i]={current:first};return refs[i];},
  useEffect:(fn,deps)=>{const i=ei++;const old=effects[i];if(!old||deps.some((d,k)=>d!==old.deps[k]))pending.push(()=>{old?.cleanup?.();effects[i]={deps,cleanup:fn()};});}
 };
 const mod={exports:{}};
 const requires=name=>({
  react,'react-native':{View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable',ActivityIndicator:'ActivityIndicator',StyleSheet:{create:x=>x}},
  '../../services/adminService':{getTwoFactorStatus:async t=>{mfaCalls++;assert.equal(t,token);return mfaResult},activateAdminRestaurantCommercially:async(...args)=>{calls.push(args);return activation(...args)}},
  '../../services/commercialActivationUI.cjs':policy,
 })[name];
 new Function('require','module','exports','window',code)(requires,mod,mod.exports,{location:{hostname:host}});
 let props={restaurant,restaurantId:id,adminUser:admin,isAuthenticated:true,token,onActivated:d=>changes.push(d),onReload:reload};
 const render=(patch={})=>{props={...props,...patch};si=ri=ei=0;pending=[];let tree=mod.exports.default(props);const nextKey=tree?.props?.key??null;if(childKey!==nextKey){effects.forEach(e=>e.cleanup?.());states=[];refs=[];effects=[];childKey=nextKey;}if(tree&&typeof tree.type==='function')tree=tree.type(tree.props);pending.forEach(fn=>fn());return tree;};
 const flush=async()=>{await Promise.resolve();await Promise.resolve();return render()};
 const flatten=tree=>tree==null?[]:Array.isArray(tree)?tree.flatMap(flatten):typeof tree==='object'?[tree,...tree.children.flatMap(flatten)]:[];
 const textOf=tree=>tree==null?'':Array.isArray(tree)?tree.map(textOf).join(''):typeof tree==='object'?tree.children.map(textOf).join(''):String(tree);
 const button=(tree,label)=>flatten(tree).find(x=>x.type==='Pressable'&&textOf(x).includes(label));
 return {render,flush,flatten,textOf,button,calls,changes,mfaCalls:()=>mfaCalls};
}
test('actual component never displays or sends activation outside a confirmed MFA admin session',async()=>{
 for(const patch of [{isAuthenticated:false},{adminUser:{role:'restaurant',accountStatus:'active'}},{adminUser:{role:'client',accountStatus:'active'}},{token:'native'}]){
  const h=harness();assert.equal(h.render(patch),null);assert.equal(h.mfaCalls(),0);assert.equal(h.calls.length,0);
 }
 const p=harness({host:'afroeat-app.vercel.app'});assert.equal(p.render(),null);assert.equal(p.mfaCalls(),0);
 const h=harness({mfaResult:{success:true,enabled:false,available:true}});h.render();const view=await h.flush();
 assert.equal(h.button(view,'Préparer'),undefined);assert.ok(h.textOf(view).includes('action verrouillée'));assert.equal(h.calls.length,0);
});
test('actual component requires confirmation and fresh code, suppresses duplicate submit, displays immutable returned date',async()=>{
 let finish;const h=harness({activation:()=>new Promise(resolve=>{finish=resolve;})});
 let view=h.render();assert.equal(h.button(view,'Préparer'),undefined);
 view=await h.flush();h.button(view,'Préparer').props.onPress();view=h.render();
 const submit=h.button(view,'Confirmer');assert.equal(submit.props.disabled,true);
 const input=h.flatten(view).find(x=>x.type==='TextInput');assert.equal(input.props.secureTextEntry,true);
 input.props.onChangeText('123456');view=h.render();const action=h.button(view,'Confirmer');assert.equal(action.props.disabled,false);
 const request=action.props.onPress();const duplicate=action.props.onPress();assert.equal(h.calls.length,1);
 assert.deepEqual(h.calls[0],[id,'123456',token]);
 view=h.render();assert.equal(h.flatten(view).find(x=>x.type==='TextInput').props.value,'');
 finish({success:true,created:true,commercialActivatedAt:DATE});await request;await duplicate;view=h.render();
 assert.equal(h.button(view,'Préparer'),undefined);assert.ok(h.textOf(view).includes('Date immuable'));assert.deepEqual(h.changes,[DATE]);
});
test('actual component never claims success on uncertain response; explicit server reload required',async()=>{
 const h=harness({activation:async()=>({success:true,created:true,commercialActivatedAt:'bad'}),reload:async()=>restaurant});
 h.render();let v=await h.flush();h.button(v,'Préparer').props.onPress();v=h.render();h.flatten(v).find(x=>x.type==='TextInput').props.onChangeText('123456');v=h.render();
 await h.button(v,'Confirmer').props.onPress();v=h.render();assert.ok(h.textOf(v).includes('Résultat non confirmé'));assert.equal(h.button(v,'Préparer'),undefined);assert.equal(h.changes.length,0);
 await h.button(v,'Recharger').props.onPress();v=h.render();assert.ok(h.button(v,'Préparer'));assert.equal(h.calls.length,1);
});
test('activated, invalid or unknown server record never presents first activation button; integration points to dedicated route',async()=>{
 for(const state of [{commercialActivationState:'activated',commercialActivatedAt:DATE},{commercialActivationState:'invalid',commercialActivatedAt:null},{commercialActivationState:undefined}]){
  const h=harness();h.render({restaurant:{...restaurant,...state}});const v=await h.flush();assert.equal(h.button(v,'Préparer'),undefined);assert.equal(h.calls.length,0);
 }
 const screen=fs.readFileSync(path.join(__dirname,'../app/admin/restaurants-details/[id].js'),'utf8');
 assert.match(screen,/<CommercialActivationCard restaurant=\{restaurant\}/);
 assert.match(fs.readFileSync(path.join(__dirname,'../services/adminService.js'),'utf8'),/apiPost\(API_ENDPOINTS.admin.restaurantCommercialActivation\(restaurantId\)/);
 assert.match(fs.readFileSync(path.join(__dirname,'../constants/api.js'),'utf8'),/restaurantCommercialActivation:[^\n]+\/activate-commercial/);
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../components/admin/CommercialActivationCard.js'),'utf8'),/setRestaurantVisibility|AsyncStorage|localStorage|console\.log/);
});

test('late activation response after logout cannot display a success or change the newly signed-in UI',async()=>{
 let finish;const h=harness({activation:()=>new Promise(resolve=>{finish=resolve;})});
 h.render();let v=await h.flush();h.button(v,'Préparer').props.onPress();v=h.render();
 h.flatten(v).find(x=>x.type==='TextInput').props.onChangeText('123456');v=h.render();
 const ongoing=h.button(v,'Confirmer').props.onPress();assert.equal(h.calls.length,1);
 assert.equal(h.render({isAuthenticated:false}),null);
 finish({success:true,created:true,commercialActivatedAt:DATE});await ongoing;
 assert.equal(h.changes.length,0);assert.equal(h.render(),null);
});
