'use strict';
const {chromium}=require('playwright');const fs=require('node:fs');
const BASE='https://afroeat-app.vercel.app';const API='https://afroeat-api-staging.vercel.app/api';const output='qa-web-responsive';fs.mkdirSync(output,{recursive:true});
const fail=(ok,message)=>{if(!ok)throw Error(message)};
async function measure(page,label){
 await page.screenshot({path:`${output}/${label}.png`,animations:'disabled'});
 const out=await page.evaluate(()=>({viewport:window.innerWidth,root:document.documentElement.scrollWidth,body:document.body.scrollWidth,images:[...document.images].filter(x=>{const r=x.getBoundingClientRect();return r.height>0&&r.bottom>=0&&r.top<window.innerHeight&&r.right>0&&r.left<window.innerWidth}).map(x=>({loaded:x.complete&&x.naturalWidth>0,w:Math.round(x.getBoundingClientRect().width),h:Math.round(x.getBoundingClientRect().height)}))}));
 console.log(label,JSON.stringify(out));fail(out.root<=out.viewport+2&&out.body<=out.viewport+2,'HORIZONTAL_OVERFLOW_'+label);return out;
}
async function run(){
 const st=await fetch(API+'/restaurants/commerce-status',{redirect:'error'});const status=await st.json();fail(st.ok&&status.marketplaceCommerceEnabled===false&&status.marketplaceTestCommerceEnabled===false,'PROD_GATE_NOT_CLOSED');console.log('PASS commerce public fermé, parcours lecture seule');
 const browser=await chromium.launch({headless:true});
 try{for(const [label,viewport,mobile] of [['mobile390',{width:390,height:844},true],['desktop1440',{width:1440,height:950},false]]){
  const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'fr-FR',timezoneId:'Europe/Zurich'});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e.message).slice(0,120)));
  await page.goto(BASE+'/',{waitUntil:'domcontentloaded',timeout:40000});await page.getByRole('heading',{name:/L’Afrique.*votre table/i}).waitFor({timeout:30000});await page.getByRole('button',{name:'Explorer',exact:true}).first().waitFor({state:'visible'});
  await measure(page,label+'-home');
  const featured=page.getByRole('link',{name:/Découvrir O.saveurs/i}).first();await featured.waitFor({state:'visible',timeout:30000});await featured.scrollIntoViewIfNeeded();await featured.screenshot({path:`${output}/${label}-cover-immediate.png`,animations:'disabled'});await measure(page,label+'-merchant-card');
  await featured.click();await page.getByText(/O.saveurs d.Afrique/i,{exact:false}).first().waitFor({state:'visible',timeout:20000});await page.getByText(/commande en ligne bientôt disponible|online ordering coming soon/i).waitFor({state:'visible',timeout:20000});fail(await page.getByRole('button',{name:/ajouter .*panier|add .*to cart/i}).count()===0,'PROD_ADD_VISIBLE');
  await measure(page,label+'-restaurant');
  const grill=page.getByRole('button',{name:'Grillades et fritures',exact:true});await grill.click();await page.getByText('Capitaine braisé',{exact:true}).waitFor({state:'visible',timeout:15000});await page.getByText('Capitaine braisé',{exact:true}).scrollIntoViewIfNeeded();await measure(page,label+'-grillades');
  const official=await page.locator('img[src*="osaveurs-official"]').count();fail(official>=4,'OFFICIAL_ASSETS_NOT_PRESENT');
  fail(errors.length===0,'PAGE_ERROR_'+label);console.log('PASS '+label+' catalogue, menu, images, blocage commande, zéro erreur JS');await ctx.close();
 }}finally{await browser.close()}
}
run().catch(e=>{console.error('WEB_QA_FAILED',e.message);process.exitCode=1;});
