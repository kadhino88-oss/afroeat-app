'use strict';
const text=v=>typeof v==='string'?v.trim():'';
const currencyOf=order=>{
 const candidate=text(order?.currency)||text(order?.financials?.currency)||text(order?.currencyCode);
 return /^[A-Za-z]{3}$/.test(candidate)?candidate.toUpperCase():'';
};
const priceText=(value,currency,locale='fr')=>{
 const amount=value==null||value===''?NaN:Number(value);
 if(!Number.isFinite(amount))return '—';
 const code=text(currency).toUpperCase();
 if(!/^[A-Z]{3}$/.test(code))return new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(amount);
 try{return new Intl.NumberFormat(locale,{style:'currency',currency:code}).format(amount);}
 catch{return new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(amount)+' '+code;}
};
const addressText=value=>{
 if(typeof value==='string')return value.trim();
 if(!value||typeof value!=='object')return '';
 return text(value.fullAddress)||text(value.address)||[text(value.street||value.line1),text(value.postalCode||value.zip),text(value.city),text(value.country)].filter(Boolean).join(', ');
};
const historicalAddress=order=>[
 order?.deliveryAddress,order?.deliveryAddressDetails,order?.address,order?.shippingAddress,order?.customerAddress,
].map(addressText).find(Boolean)||'';
const totalOf=order=>{const value=order?.totalPrice??order?.financials?.totalPrice??order?.total;return value!=null&&value!==''&&Number.isFinite(Number(value))?Number(value):null;};
const isPickup=order=>['pickup','à emporter','a emporter'].includes(text(order?.fulfillment).toLowerCase());
const isUnpaid=value=>['non payé','non paye','unpaid','pending','not_paid','not paid'].includes(text(value).toLowerCase());
module.exports={currencyOf,priceText,historicalAddress,totalOf,isPickup,isUnpaid};
