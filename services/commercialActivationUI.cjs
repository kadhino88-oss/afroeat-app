'use strict';

const ID=/^[a-f0-9]{24}$/i;
const HOST=/^afroeat-admin(?:-[a-z0-9-]+)?\.vercel\.app$/;
const ISO=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const mayUseCommercialActivation=({hostname, isAuthenticated, user, token, restaurantId})=>
  HOST.test(String(hostname||''))&&isAuthenticated===true&&user?.role==='admin'&&user?.accountStatus==='active'&&
  typeof token==='string'&&token.startsWith('web-ui:')&&token.length>7&&ID.test(String(restaurantId||''));
const exactActivationDate=(value,now=Date.now())=>{
  if(typeof value!=='string'||!ISO.test(value))return null;
  const n=Date.parse(value);
  return Number.isFinite(n)&&n>0&&n<=now&&new Date(n).toISOString()===value?value:null;
};
const activationPresentation=(restaurant,now=Date.now())=>{
  const state=restaurant?.commercialActivationState, raw=restaurant?.commercialActivatedAt;
  if(state==='activated'){
    const date=exactActivationDate(raw,now);if(!date)return {state:'invalid'};
    const expiry=new Date(Date.parse(date)+30*86400000).toISOString();
    return {state:'activated',date,expiry,introductory:now<Date.parse(expiry)};
  }
  if(state==='not_activated'&&(raw===null||raw===undefined))return {state};
  return {state:'invalid'};
};
const mayPrepareActivation=({allowed,mfa,restaurant,presentation})=>
  allowed===true&&mfa?.success===true&&mfa?.enabled===true&&mfa?.available===true&&presentation.state==='not_activated'&&
  restaurant?.isActive===true&&restaurant?.isOpen===true&&restaurant?.businessType==='restaurant'&&
  restaurant?.owner?.role==='restaurant'&&restaurant.owner.accountStatus==='active'&&restaurant.owner.isIdentityVerified===true&&restaurant.owner.isWorkAuthorized===true;
const maySubmitActivation=({confirming,code,busy,uncertain,...context})=>mayPrepareActivation(context)&&
  confirming===true&&typeof code==='string'&&/^\d{6}$/.test(code)&&!busy&&!uncertain;
const activationPayload=code=>{
  if(typeof code!=='string'||!/^\d{6}$/.test(code))throw Error('Code de sécurité invalide.');
  return {confirm:'ACTIVATE_COMMERCIAL',code};
};
const acceptedActivationResponse=(result,now=Date.now())=>{
  const date=exactActivationDate(result?.commercialActivatedAt,now);
  if(result?.success!==true||typeof result.created!=='boolean'||!date)throw Object.assign(Error('Réponse non confirmée.'),{code:'ACTIVATION_RESPONSE_UNCONFIRMED'});
  return {date,created:result.created};
};
const failureCopy={
 CODE_INVALID:'Code incorrect ou déjà utilisé. Attendez un nouveau code MFA.',
 COMMERCIAL_ACTIVATION_CLOSED:'Les ventes réelles ou ce commerce ne sont pas encore autorisés. Aucun changement effectué.',
 ACTIVATION_DATABASE_NOT_READY:'Base officielle non confirmée. Aucun changement effectué.',
 ACTIVATION_ORDER_SAFETY_NOT_READY:'Sécurité des commandes non confirmée. Aucun changement effectué.',
 ACTIVATION_RESTAURANT_NOT_READY:'Commerce fermé, inactif ou localisation non validée. Aucun changement effectué.',
 ACTIVATION_RATES_NOT_READY:'Tarifs de cette devise non configurés. Aucun changement effectué.',
 ACTIVATION_RECORD_INVALID:'Date d’activation incohérente. Une vérification est nécessaire; ne pas réinitialiser la date.',
 ACTIVATION_MENU_NOT_READY:'Aucun plat disponible. Aucun changement effectué.',
 ACTIVATION_SETTLEMENT_NOT_READY:'Compte et versements partenaire non vérifiés. Aucun changement effectué.',
 ACTIVATION_HISTORY_REVIEW_REQUIRED:'Ce commerce a déjà un historique de commandes. Vérifiez la date de première activation; ne la remettez pas à zéro.',
 ACTIVATION_CHANGED:'La fiche a changé pendant la validation. Rechargez-la avant une nouvelle tentative.',
 ACTIVATION_ADMIN_REQUIRED:'Session administrateur non autorisée.',
 INVALID_ACTIVATION_REQUEST:'Confirmation ou code manquant.',
};
const activationFailure=error=>{
 const known=failureCopy[error?.code];
 if(known&&[400,403,409].includes(error?.status))return {message:known,uncertain:error.code==='ACTIVATION_CHANGED'};
 return {message:'Résultat non confirmé. Rechargez la fiche avant toute nouvelle tentative; ne créez pas de nouvelle activation.',uncertain:true};
};
module.exports={mayUseCommercialActivation,activationPresentation,mayPrepareActivation,maySubmitActivation,activationPayload,acceptedActivationResponse,activationFailure};
