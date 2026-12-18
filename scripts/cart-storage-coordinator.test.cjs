const test = require('node:test');
const assert = require('node:assert/strict');
const { createCartStorageCoordinator } = require('../services/cartStorageCoordinator');
const item = { _id: 'plat-factice', quantity: 1 };

const fixture = (extra = {}) => {
  let saved = JSON.stringify([item]);
  let displayed = [];
  const calls = [];
  const storage = {
    getItem: async () => { calls.push('read'); return saved; },
    setItem: async (_key,value) => { calls.push('write'); saved=value; },
    removeItem: async () => { calls.push('remove'); saved=null; },
  };
  const state = {
    get saved() { return saved; },
    set saved(value) { saved=value; },
    get displayed() { return displayed; },
    calls,
    storage,
  };
  return {state, cart:createCartStorageCoordinator({
    storage, key:'@fixture-factice', normalize:x=>Array.isArray(x)?x:[],
    onItems:next=>{ displayed=next; }, onError:e=>calls.push('error:'+e),
    ...extra,
  })};
};

test('erreur de lecture transitoire : ni effacement ni écrasement, récupération au prochain essai', async () => {
  const {cart,state}=fixture();
  const read=state.storage.getItem;
  state.storage.getItem=async()=>{ throw new Error('Lecture simulée interrompue'); };
  assert.equal(await cart.hydrate(),false);
  await assert.rejects(cart.update(x=>[...x,{_id:'v',quantity:2}]),{code:'CART_STORAGE_UNAVAILABLE'});
  assert.equal(state.saved,JSON.stringify([item]));
  assert.equal(state.calls.some(x=>x==='remove'||x==='write'),false);
  state.storage.getItem=read;
  assert.equal(await cart.hydrate(),true);
  assert.deepEqual(state.displayed,[item]);
});

test('première action avant hydratation : lit l’existant, ne remplace pas le panier sauvegardé par vide', async () => {
  const {cart,state}=fixture();
  const added={_id:'autre-plat-factice',quantity:1};
  await cart.update(x=>[...x,added]);
  assert.deepEqual(state.displayed,[item,added]);
  assert.deepEqual(state.calls,['read','write']);
});

test('une lecture lente et deux actions utilisent chacune le dernier état sans écraser les modifications', async () => {
  const {cart,state}=fixture();
  const read=state.storage.getItem;
  let release;
  const blocked=new Promise(r=>{release=r;});
  let first=true;
  state.storage.getItem=async()=>{const snapshot=await read();if(first){first=false;await blocked;}return snapshot;};
  const loading=cart.hydrate();
  const increase=x=>x.map(i=>({...i,quantity:i.quantity+1}));
  const updateA=cart.update(increase),updateB=cart.update(increase);
  const refresh=cart.hydrate();
  release();
  await Promise.all([loading,updateA,updateB,refresh]);
  assert.deepEqual(state.displayed,[{...item,quantity:3}]);
  assert.deepEqual(JSON.parse(state.saved),state.displayed);
  assert.deepEqual(state.calls,['read','write','write','read']);
});

test('si l’écriture échoue, une relance de lecture n’écrase pas la version plus récente en mémoire', async () => {
  const {cart,state}=fixture();
  await cart.hydrate();
  const write=state.storage.setItem;
  state.storage.setItem=async()=>{throw new Error('Espace temporairement indisponible');};
  const next=[{...item,quantity:4}];
  await cart.update(()=>next);
  assert.equal(state.saved,JSON.stringify([item]));
  assert.deepEqual(state.displayed,next);
  state.storage.setItem=write;
  await cart.hydrate();
  assert.equal(state.saved,JSON.stringify(next));
  assert.deepEqual(state.displayed,next);
  assert.deepEqual(state.calls,['read','error:write','write']);
});

test('JSON corrompu après hydratation ne remplace pas un panier vivant', async () => {
  const {cart,state}=fixture();
  await cart.hydrate();
  state.saved='{"panier":"incomplet"';
  assert.equal(await cart.hydrate(),false);
  assert.deepEqual(state.displayed,[item]);
  assert.equal(state.saved,'{"panier":"incomplet"');
  assert.equal(state.calls.includes('remove'),false);
});
