'use strict';
const EXTRA_KINDS=['address_proof','business_ownership','independent_registration','social_compliance','activity_insurance','driving_licence','vehicle_registration'];
function allowedExtraKinds(role,status){
 if(role==='restaurant'&&status==='business')return ['address_proof','business_ownership','activity_insurance'];
 if(role==='livreur'&&status==='employee')return ['address_proof','activity_insurance','driving_licence','vehicle_registration'];
 if(role==='livreur'&&status==='independent')return ['address_proof','independent_registration','social_compliance','activity_insurance','driving_licence','vehicle_registration'];
 return [];
}
const statusOptions=role=>role==='restaurant'?['business']:role==='livreur'?['employee','independent']:[];
function requestedKinds(data,now=Date.now()){
 if(data?.extraRequestsEnabled!==true)return [];
 return [...new Set((Array.isArray(data.extraRequests)?data.extraRequests:[]).filter(r=>EXTRA_KINDS.includes(r?.kind)&&new Date(r?.expiresAt).getTime()>now).map(r=>r.kind))];
}
module.exports={EXTRA_KINDS,allowedExtraKinds,statusOptions,requestedKinds};
