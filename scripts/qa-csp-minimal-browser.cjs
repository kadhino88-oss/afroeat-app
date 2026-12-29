'use strict';
// Isolated QA only: HTTPS loopback, exact Web source, synthetic guest data, zero external network.
const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const source=path.resolve(process.argv[2]),dist=path.resolve(process.argv[3]);
const {createGateway,SESSION,CHALLENGE,CSRF}=require(path.join(source,'server/webSessionGateway.cjs'));
const {isAllowedPaymentUrl}=require(path.join(source,'services/inputGuards.js'));
const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
const liveConfig=JSON.parse(fs.readFileSync(path.join(source,'vercel.json')));
const rule=liveConfig.headers.find(r=>r.source==='/(.*)');
const live=rule.headers.find(h=>h.key==='Content-Security-Policy').value;
assert.equal(live,"frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self' https://checkout.stripe.com");
const reportOnly=rule.headers.find(h=>h.key==='Content-Security-Policy-Report-Only').value;
const hashes=['67fhrP0+BkBqmgGGXTtgiVO/9EQs3QruYNU/7fnRkI8=','NWIPYgOGIbJv/yKnWPTiNPsr8WSS4g7fncXDGOlvlLY=','sCgL33g6znbD9sDwZ+I0WwTHPV0k7OKqHW5AH9tOEtY='];
// Only enforce script policy; keep LIVE form-action/frame-ancestors/base-uri/object-src and all other headers.
const policy=live+"; script-src 'self' "+hashes.map(h=>"'sha256-"+h+"'").join(' ')+" https://checkout.stripe.com https://js.stripe.com https://*.js.stripe.com; script-src-attr 'none'";
assert(!policy.includes("'unsafe-inline'")&&!policy.includes("'unsafe-eval'"));
assert(isAllowedPaymentUrl('https://checkout.stripe.com/c/pay/cs_test_fixture'));
assert(!isAllowedPaymentUrl('https://checkout.stripe.com.evil.invalid/pay'));
assert(policy.includes("form-action 'self' https://checkout.stripe.com"));
assert.match(fs.readFileSync(path.join(source,'services/stripeService.web.js'),'utf8'),/window\.location\.assign\(checkoutUrl\)/);
console.log('PASS candidate only adds script-src/attr, Stripe Checkout documented HTTPS destination allowed; no payment attempted');
let origin,gateway;const responses=[],nonGet=[],external=[];
const center={latitude:46.195,longitude:6.235}; // fixed public application default, not a device
function rec(i,name,kind,delta,isPublic=false){return {name:'RECETTE — '+name,cuisine:'Africaine',latitude:center.latitude+delta,longitude:center.longitude,address:'Adresse fictive · recette locale',city:'Zone de démonstration',country:'FR',isOpen:true,isActive:true,onlineOrderingEligible:false,rating:0,ratingCount:0,distanceKm:Math.round(111.19*delta*100)/100,...(isPublic?{id:'qa-public-'+i,source:'public-directory',isPublicListing:true,category:kind}:{_id:i.toString(16).padStart(24,'0'),businessType:kind})};}
const partners=[rec(1,'Épicerie proche','grocery',.012),rec(2,'Épicerie lointaine','grocery',.25),rec(3,'Boissons proches','drinks',.01),rec(4,'Boutique proche','shop',.012),rec(5,'Restaurant proche','restaurant',.018)];
const directory=Array.from({length:10},(_,i)=>rec(100+i,'Annuaire restaurant '+(i+1),'restaurant',.003+i*.001,true));
directory.push(rec(120,'Annuaire épicerie proche','african-grocery',.017,true),rec(121,'Annuaire épicerie lointaine','african-grocery',.25,true));
const flags={marketplaceCommerceEnabled:false,marketplaceTestCommerceEnabled:false,marketplaceOrderSafetyReady:true};
const within=(x,r)=>x.filter(p=>p.distanceKm<=r);
function setHeaders(res){res.setHeader('Content-Security-Policy',policy);res.setHeader('Content-Security-Policy-Report-Only',reportOnly);res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Permissions-Policy','geolocation=(), camera=(), microphone=(), payment=()');}
const probeHtml='<!doctype html><meta charset="utf-8"><title>Local CSP proof</title><p id="external">pending</p><p id="inline">blocked</p><p id="handler">blocked</p><p id="eval">blocked</p><button id="probe" onclick="document.getElementById(\'handler\').textContent=\'executed\'">Probe</button><script src="/__csp_probe.js"></script><script>document.getElementById("inline").textContent="executed"</script>';
const probeJs='document.getElementById("external").textContent="executed";try{eval("document.getElementById(\'eval\').textContent=\'executed\'")}catch(e){}';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml','.ico':'image/x-icon'};
function output(req,res,status,type,body){res.writeHead(status,{'Content-Type':type});res.end(req.method==='HEAD'?undefined:body);}
const server=https.createServer({key:fs.readFileSync(process.argv[4]),cert:fs.readFileSync(process.argv[5])},async(req,res)=>{
 try{setHeaders(res);const u=new URL(req.url,origin);if(u.origin!==origin)return output(req,res,403,'text/plain','Denied');
 if(!['GET','HEAD'].includes(req.method)){nonGet.push(u.pathname==='/api/web-session'?u.searchParams.get('route')||'unknown':u.pathname);return output(req,res,403,'application/json',JSON.stringify({success:false,message:'Local QA read-only'}));}
 if(u.pathname==='/api/web-session'){
  const out=await gateway(new Request(u.href,{method:req.method,headers:new Headers(req.headers)}));
  for(const [k,v] of out.headers)if(k!=='set-cookie')res.setHeader(k,v);
  const cookies=out.headers.getSetCookie();if(cookies.length)res.setHeader('set-cookie',cookies);
  responses.push({route:u.searchParams.get('route'),status:out.status});
  res.writeHead(out.status);return res.end(Buffer.from(await out.arrayBuffer()));
 }
 if(u.pathname.startsWith('/api/'))return output(req,res,403,'text/plain','Denied');
 if(u.pathname==='/__csp_probe')return output(req,res,200,types['.html'],probeHtml);
 if(u.pathname==='/__csp_probe.js')return output(req,res,200,types['.js'],probeJs);
 let rel=decodeURIComponent(u.pathname).replace(/^\/+/, '');if(rel.startsWith('assets/node_modules/'))rel=rel.replace('assets/node_modules/','assets/vendor/');const abs=path.resolve(dist,rel||'index.html');
 if(abs!==dist&&!abs.startsWith(dist+path.sep))return output(req,res,403,'text/plain','Denied');
 let file=abs;
 if(!fs.existsSync(file)||!fs.statSync(file).isFile())file=abs+'.html';
 if(!fs.existsSync(file)||!fs.statSync(file).isFile())return output(req,res,404,'text/plain','Not found');
 return output(req,res,200,types[path.extname(file)]||'application/octet-stream',fs.readFileSync(file));
 }catch{return output(req,res,500,'text/plain','Local QA error');}
});
async function main(){
 let browser;
 try{
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
  origin='https://127.0.0.1:'+server.address().port;
  // Explicit local injected config and synthetic upstream ONLY. Production getConfig unchanged.
  gateway=createGateway({config:{mode:'TEST',origin,base:'https://afroeat-api-test.vercel.app/api',admin:false},fetchUpstream:async(url,opts)=>{
   const u=new URL(url);assert.equal(u.origin,'https://afroeat-api-test.vercel.app');assert.equal(opts.method,'GET');
   const p=u.pathname.replace(/^\/api/,'');
   const radius=Number(u.searchParams.get('maxDistance')||u.searchParams.get('radius')||50);
   if(p==='/restaurants/commerce-status')return Response.json(flags);
   if(p==='/restaurants'||p==='/restaurants/nearby')return Response.json({restaurants:within(partners,radius)});
   if(p==='/places/nearby')return Response.json({restaurants:within(directory.filter(x=>x.category==='restaurant'),radius),total:10});
   if(p==='/places/groceries/nearby')return Response.json({groceries:within(directory.filter(x=>x.category==='african-grocery'),radius)});
   if(p==='/menu'||p.startsWith('/menu/restaurant/'))return Response.json({items:[]});
   return Response.json({success:false},{status:404});
  }});
  browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:390,height:844},locale:'en-US',ignoreHTTPSErrors:true,serviceWorkers:'block',permissions:[]});
  await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin){external.push(u.origin);return route.abort('blockedbyclient');}return route.continue();});
  const page=await context.newPage();
  await page.addInitScript(()=>{window.__cspQA=[];document.addEventListener('securitypolicyviolation',e=>window.__cspQA.push({directive:e.effectiveDirective,disposition:e.disposition,blocked:e.blockedURI==='inline'||e.blockedURI==='eval'?e.blockedURI:'other'}));});
  const scriptViolations=()=>page.evaluate(()=>window.__cspQA.filter(e=>e.disposition==='enforce'&&e.directive.startsWith('script-src')));
  async function route(p){const response=await page.goto(origin+p,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);assert.equal(response.headers()['content-security-policy'],policy);}
  async function assertNoScript(label){const v=await scriptViolations();assert.deepEqual(v,[],label);console.log('PASS '+label+' (no enforced script violation)');}
  await route('/');await page.waitForFunction(()=>/afroeat/i.test(document.body.innerText),null,{timeout:45000});
  const manifest=await page.evaluate(async()=>{const link=document.querySelector('link[rel="manifest"]');if(!link)throw Error('manifest link missing');const r=await fetch(link.href);const m=await r.json();const icons=await Promise.all(m.icons.map(async i=>({sizes:i.sizes,ok:(await fetch(new URL(i.src,link.href))).ok})));return {ok:r.ok,display:m.display,start:m.start_url,icons};});
  assert(manifest.ok&&manifest.display==='standalone'&&manifest.start==='/'&&manifest.icons.some(i=>i.ok&&i.sizes==='192x192')&&manifest.icons.some(i=>i.ok&&i.sizes==='512x512'));
  await assertNoScript('home + PWA manifest/192/512 icons');
  await route('/explore');const all=page.getByRole('button',{name:/^(Filter by All|Filtrer par Tous)$/i});await all.waitFor({state:'visible',timeout:45000});
  assert.equal(await all.getAttribute('aria-pressed'),'true');
  const category=page.getByRole('button',{name:/^(Filter by African|Filtrer par Africaine)$/i});await category.waitFor({state:'visible',timeout:45000});
  await category.click();await page.waitForFunction(()=>[...document.querySelectorAll('[role="button"]')].some(n=>/^(Filter by African|Filtrer par Africaine)$/i.test(n.getAttribute('aria-label')||'')&&n.getAttribute('aria-pressed')==='true'));
  assert.equal(await all.getAttribute('aria-pressed'),'false');await all.click();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role="button"]')].some(n=>/^(Filter by All|Filtrer par Tous)$/i.test(n.getAttribute('aria-label')||'')&&n.getAttribute('aria-pressed')==='true'));
  await assertNoScript('actual guest Explore category changes and resets');
  const nav=page.getByRole('link',{name:/^(Cart|Panier)$/i});await nav.waitFor({state:'visible',timeout:45000});await nav.click();
  await page.waitForURL(/\/cart\/?(?:\?|$)/);await page.getByText(/Your cart is empty|Ton panier est vide/i).waitFor({state:'visible',timeout:45000});
  await assertNoScript('actual guest cart navigation/empty cart');
  await route('/auth/login?role=client');await page.locator('input[type="password"]').waitFor({state:'visible',timeout:45000});assert((await page.locator('input').count())>=2);
  const guest=await page.evaluate(async()=>{
   const csrf=await fetch('/api/web-session?route=%2Fsession%2Fcsrf',{headers:{'X-Afroeat-Web':'1'}});
   const profile=await fetch('/api/web-session?route=%2Fusers%2Fme',{headers:{'X-Afroeat-Web':'1'}});
   const blocked=await fetch('/api/web-session?route=%2Fusers%2Fme');
   const j=await profile.json();const b=await blocked.json();
   return {csrf:csrf.status,profile:profile.status,code:j.code,noHeader:blocked.status,noHeaderCode:b.code,cookieInvisible:!document.cookie.includes('__Host-afroeat_')};
  });
  assert.deepEqual(guest,{csrf:200,profile:401,code:'BFF_SESSION',noHeader:403,noHeaderCode:'BFF_ORIGIN',cookieInvisible:true});
  const cookies=await context.cookies(origin);assert(cookies.some(c=>c.name===CSRF&&c.httpOnly&&c.secure&&c.sameSite==='Lax'));assert(!cookies.some(c=>c.name===SESSION||c.name===CHALLENGE));
  await assertNoScript('guest login form and real injected gateway 401/403 Secure HttpOnly CSRF, no login');
  await route('/__csp_probe');await page.locator('#probe').click();await page.waitForTimeout(250);
  const markers=await page.evaluate(()=>Object.fromEntries(['external','inline','handler','eval'].map(id=>[id,document.getElementById(id).textContent])));
  assert.deepEqual(markers,{external:'executed',inline:'blocked',handler:'blocked',eval:'blocked'});
  const v=await scriptViolations();assert(v.some(e=>e.blocked==='inline'&&e.directive==='script-src-elem'));assert(v.some(e=>e.blocked==='inline'&&e.directive==='script-src-attr'));assert(v.some(e=>e.blocked==='eval'));
  assert(!nonGet.some(x=>x!=='/monitoring/client-error'),'No auth/order/payment writes attempted');
  console.log('PASS browser blocked unapproved inline script, inline handler and eval; external self script ran.');
  console.log('PASS zero real outbound requests: all external requests aborted; local non-GET writes denied; no Stripe, login, account or order.');
  console.log('CSP_POLICY_SHA256='+crypto.createHash('sha256').update(policy).digest('hex'));
  await context.close();
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(e=>{console.error('CSP_QA_FAILED',e?.name||'Error',String(e?.message||'').slice(0,350));process.exitCode=1;});
