'use strict';
// Server User model enum, not the UI-selected role or legacy route aliases.
const SERVER_ROLES=Object.freeze(['client','restaurant','livreur','admin']);
const serverRole=value=>typeof value==='string'&&SERVER_ROLES.includes(value)?value:null;
// Compatibility only for the role picker/legacy local preference. These
// aliases are present in pre-existing frontend route mappings, NOT User enum.
const SELECTED_ROLE_ALIASES=Object.freeze({resto:'restaurant',partner_restaurant:'restaurant',driver:'livreur',delivery:'livreur',courier:'livreur',administrator:'admin',ops:'admin',superadmin:'admin','super-admin':'admin'});
const selectedRole=value=>{
 if(typeof value!=='string')return null;
 const key=value.trim().toLowerCase();
 return serverRole(key)||(Object.hasOwn(SELECTED_ROLE_ALIASES,key)?SELECTED_ROLE_ALIASES[key]:null);
};
const invalidServerRole=()=>Object.assign(new Error('Rôle du compte invalide. Reconnectez-vous.'),{code:'AUTH_INVALID_SERVER_ROLE'});
const hasServerIdentity=user=>Boolean(user&&typeof user==='object'&&typeof (user._id||user.id)==='string'&&(user._id||user.id).trim()&&serverRole(user.role));
const requireServerRole=user=>{if(!hasServerIdentity(user))throw invalidServerRole();return user.role;};
module.exports={SERVER_ROLES,serverRole,selectedRole,hasServerIdentity,requireServerRole,invalidServerRole};
