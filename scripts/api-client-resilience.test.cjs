const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const clientSource = readFileSync(path.join(__dirname,'../services/apiClient.js'),'utf8');
const recoverySource = readFileSync(path.join(__dirname,'../services/orderRecovery.cjs'),'utf8');
const orderSource = readFileSync(path.join(__dirname,'../services/orderService.js'),'utf8');
const authSource = readFileSync(path.join(__dirname,'../services/apiAuthPolicy.js'),'utf8');
// Only the local fixture deadline is enlarged; production timeouts are unchanged.
const LOCAL_BODY_TIMEOUT_MS = 600;
const asData = (s) => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');

async function fixture(t, routes) {
  const calls = [];
  const server = createServer((req,res) => {
    calls.push({ method: req.method, url: req.url });
    routes(req,res,calls);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const source = clientSource
    .replace("import { API_BASE_URL, API_CONFIG } from '../constants/api';",
      'const API_BASE_URL = ' + JSON.stringify(origin) + '; const API_CONFIG = {};')
    .replace("from './requestAbortScope.cjs'", 'from ' + JSON.stringify(pathToFileURL(path.join(__dirname,'../services/requestAbortScope.cjs')).href))
    .replace("from './apiAuthPolicy'", 'from ' + JSON.stringify(asData(authSource.replace('module.exports =', 'export'))));
  const clientModule = asData(source);
  const client = await import(clientModule);
  return {client, calls, clientModule, origin};
}
const asJson = (res, status, object) => {
  res.writeHead(status,{'Content-Type':'application/json'});
  res.end(JSON.stringify(object));
};

test('un vrai 200 dont le corps est bloqué ne devient jamais une commande réussie', async (t) => {
  const {client,calls} = await fixture(t, (_req,res) => {
    res.writeHead(200,{'Content-Type':'application/json'});
    res.write('{"success":');
    // Wait past the client deadline and let the test tear down the socket.
  });
  await assert.rejects(client.apiPost('/recette/commandes', { article: 'factice' }, null,
    { timeout: LOCAL_BODY_TIMEOUT_MS }), /expiré/);
  assert.equal(calls.length,1);
});

test('un GET reprend après interruption de corps puis renvoie uniquement les données complètes', async (t) => {
  const {client,calls} = await fixture(t, (_req,res,observed) => {
    if (observed.length === 1) {
      res.writeHead(200,{'Content-Type':'application/json'});
      res.write('{"items":');
      return;
    }
    asJson(res,200,{ items:['factice'] });
  });
  assert.deepEqual(await client.apiGet('/recette/catalogue',null,{timeout:LOCAL_BODY_TIMEOUT_MS}),
    { items:['factice'], success:true, status:200 });
  assert.deepEqual(calls.map(c=>c.method), ['GET','GET']);
});

test('JSON illisible sur 200 : erreur intelligible, jamais succès synthétique', async (t) => {
  const {client,calls} = await fixture(t, (_req,res) => {
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end('{"unexpected":');
  });
  await assert.rejects(client.apiGet('/recette/catalogue'),
    { code:'API_INVALID_RESPONSE', message:/réponse incomplète ou illisible/ });
  assert.equal(calls.length,1);
});

test('HTML d’un proxy n’apparaît pas au client et ne prend pas la place du catalogue', async (t) => {
  const {client,calls} = await fixture(t, (_req,res,observed) => {
    res.writeHead(observed.length === 1 ? 503 : 200,{'Content-Type':'text/html'});
    res.end('<html><body>Information de diagnostic factice.</body></html>');
  });
  await assert.rejects(client.apiGet('/recette/catalogue'), { code:'API_INVALID_RESPONSE' });
  assert.equal(calls.length,2);
});

test('même si une option appelle à réessayer, jamais deux POST après 503', async (t) => {
  const {client,calls} = await fixture(t, (_req,res) => {
    asJson(res,503,{message:'Réessaie plus tard.'});
  });
  await assert.rejects(client.apiPost('/recette/commandes', {article:'factice'},null,{retries:1}), {status:503});
  assert.equal(calls.length,1);
});

test('erreur JSON structurée, 401 de session et réponse 204 conservent leur contrat', async (t) => {
  const {client} = await fixture(t, (req,res) => {
    if (req.url === '/recette/no-content') {
      res.writeHead(204,{'Content-Type':'application/json'});
      res.end();
    } else if (req.url === '/recette/garde') asJson(res,401,{message:'Session expirée.'});
    else asJson(res,409,{message:'Article indisponible.',code:'ITEM_GONE'});
  });
  assert.deepEqual(await client.apiGet('/recette/no-content'),{success:true,status:204});
  let rejected=0;
  client.setUnauthorizedHandler(() => { rejected += 1; });
  await assert.rejects(client.apiGet('/recette/garde','test-local-factice'),{status:401});
  assert.equal(rejected,1);
  await assert.rejects(client.apiPost('/recette/commandes'),e=>e.status===409 && e.data.code==='ITEM_GONE');
});

test('connexion refusée avant les en-têtes : message public sans trace système', async (t) => {
  const {client} = await fixture(t,(req)=>req.socket.destroy());
  await assert.rejects(client.apiGet('/recette/offline',null,{retries:0,timeout:150}),
    {message:'Impossible de contacter le serveur. Vérifie ta connexion.'});
});

test('double clic et réponse perdue : la reprise retrouve un seul enregistrement de recette', async (t) => {
  const fakeOrders = new Map();
  const keys = [];
  const id = 'a'.repeat(24);
  const {clientModule,origin,calls} = await fixture(t, (req,res) => {
    const key = req.headers['idempotency-key'];
    keys.push(key);
    if (!fakeOrders.has(key)) {
      fakeOrders.set(key,{ _id:id, totalPrice:25, currency:'EUR' });
      // The dummy handler recorded an order, but the client never got the response.
      // No checkout backend, payment API or external network is involved.
      req.resume();
      req.on('end',() => req.socket.destroy());
      return;
    }
    asJson(res,200,{order:fakeOrders.get(key)});
  });
  const storage = asData(`const map=new Map(); export default {
    getItem: async k=>map.get(k) || null,
    setItem: async (k,v)=>map.set(k,v),
    removeItem: async k=>map.delete(k)
  }; // ${origin}`);
  const orderModule = await import(asData(orderSource
    .replace("'@react-native-async-storage/async-storage'",JSON.stringify(storage))
    .replace("'./apiClient'",JSON.stringify(clientModule))
    .replace("'./orderRecovery.cjs'",JSON.stringify(asData('const module={exports:{}};\n'+recoverySource+'\nexport default module.exports;')))
    .replace("import { API_ENDPOINTS } from '../constants/api';",
      "const API_ENDPOINTS = { orders: { create: '/recette/commandes' } };")));
  const payload = {
    restaurant:'b'.repeat(24), fulfillment:'pickup', items:[{menuItem:'c'.repeat(24),quantity:1}],
  };
  const first = await Promise.allSettled([
    orderModule.createOrder(payload,'jeton-factice','a'.repeat(24)),
    orderModule.createOrder(payload,'jeton-factice','a'.repeat(24)),
  ]);
  assert.deepEqual(first.map(outcome=>outcome.status),['rejected','rejected']);
  assert.equal(calls.length,1);
  assert.equal(fakeOrders.size,1);
  const retry = await orderModule.createOrder(payload,'jeton-factice','a'.repeat(24));
  assert.equal(retry.order._id,id);
  assert.equal(calls.length,2);
  assert.equal(fakeOrders.size,1);
  assert.ok(keys[0]);
  assert.equal(keys[0],keys[1]);
});

test('erreur 5xx ne révèle ni message interne ni données techniques',async t=>{
  const {client}=await fixture(t,(_q,r)=>asJson(r,500,{message:'FIXTURE_PRIVATE_STACK_SENTINEL',details:'FIXTURE_PRIVATE_DATA_SENTINEL'}));
  await assert.rejects(client.apiGet('/recette/erreur',null,{retries:0}),e=>{
    assert.equal(e.status,500);assert.equal(e.message,'Erreur interne du serveur.');assert.equal(e.data,null);return true;
  });
});
