'use strict';
const {currencyOf,totalOf,priceText}=require('./orderPresentation.cjs');
// Sales volume of explicitly paid, non-cancelled orders, not revenue received
// by the restaurant. The real backend payment status is canonical "Payé".
const validStatuses=new Set(['en attente','pending','confirmée','confirmee','confirmed','en préparation','en preparation','preparing','préparation','preparation','prête','prete','ready','en livraison','out_for_delivery','delivering','livrée','livree','delivered']);
function sumPaidOrderTotals(orders=[]){
 const sums=new Map();let unverifiedCount=0;
 for(const order of Array.isArray(orders)?orders:[]){
  if(order?.paymentStatus!=='Payé')continue;
  const status=String(order?.status||'').trim().toLowerCase();
  if(['annulée','annulee','cancelled','canceled','remboursée','remboursee','refunded'].includes(status))continue;
  const currency=currencyOf(order),raw=order?.totalPrice??order?.financials?.totalPrice??order?.total,value=totalOf(order);
  const cents=Math.round(Number(value)*100);
  if(!validStatuses.has(status)||!currency||!['number','string'].includes(typeof raw)||!Number.isFinite(value)||value<0||!Number.isSafeInteger(cents)||!Number.isSafeInteger((sums.get(currency)||0)+cents)){unverifiedCount++;continue;}
  sums.set(currency,(sums.get(currency)||0)+cents);
 }
 return {totals:[...sums].sort(([a],[b])=>a.localeCompare(b)).map(([currency,cents])=>({currency,total:cents/100})),unverifiedCount};
}
function formatPaidOrderTotals(summary,restaurantCurrency,locale='fr'){
 if(summary?.totals?.length)return summary.totals.map(({total,currency})=>priceText(total,currency,locale)).join(' · ');
 if(summary?.unverifiedCount)return '—';
 const currency=currencyOf({currency:restaurantCurrency});
 return currency?priceText(0,currency,locale):'—';
}
module.exports={sumPaidOrderTotals,formatPaidOrderTotals};
