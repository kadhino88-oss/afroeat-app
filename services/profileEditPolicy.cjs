'use strict';
const text=v=>typeof v==='string'?v.trim():'';
const MAX_AVATAR_BYTES=256*1024;
const avatarUri=user=>Object.prototype.hasOwnProperty.call(user||{},'profileImage')
  ? text(user.profileImage) : text(user?.avatar||user?.photo||user?.image);
const profileDraft=user=>({name:text(user?.name)||text([user?.firstName,user?.lastName].filter(Boolean).join(' ')),phone:text(user?.phone),avatarDataUrl:undefined});
const canonicalPhone=v=>{
 const raw=text(v);
 if(!raw)return '';
 if(!/^\+?[0-9 ().-]+$/.test(raw))throw Object.assign(Error('PHONE_INVALID'),{code:'PHONE_INVALID'});
 const cleaned=raw.replace(/[ ().-]/g,'');
 if(!/^\+?\d{7,15}$/.test(cleaned))throw Object.assign(Error('PHONE_INVALID'),{code:'PHONE_INVALID'});
 return cleaned;
};
const base64Bytes=value=>{
 if(typeof value!=='string'||!value||value.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))return -1;
 return value.length/4*3-(value.endsWith('==')?2:value.endsWith('=')?1:0);
};
const makeJpegDataUrl=base64=>{
 const size=base64Bytes(base64);
 return size>0&&size<=MAX_AVATAR_BYTES&&base64.startsWith('/9j/')?'data:image/jpeg;base64,'+base64:null;
};
const buildProfileChanges=(user,draft)=>{
 const base=profileDraft(user), name=text(draft?.name), phone=text(draft?.phone), patch={};
 if(name!==base.name){
  if(name.length<2||name.length>120)throw Object.assign(Error('NAME_INVALID'),{code:'NAME_INVALID'});
  patch.name=name;
 }
 if(phone!==base.phone){
  const normalized=canonicalPhone(phone);
  if(normalized!==base.phone)patch.phone=normalized;
 }
 if(draft?.avatarDataUrl!==undefined){
  const value=draft.avatarDataUrl;
  if(value!=='' && (typeof value!=='string'||makeJpegDataUrl(value.replace(/^data:image\/jpeg;base64,/,''))!==value)){
   throw Object.assign(Error('AVATAR_INVALID'),{code:'AVATAR_INVALID'});
  }
  if(value!==avatarUri(user))patch.avatarDataUrl=value;
 }
 return patch;
};
const memberSince=(user,locale)=>{
 if(!user?.createdAt)return '';
 const d=new Date(user.createdAt);
 return Number.isFinite(d.getTime())?d.toLocaleDateString(locale||'fr',{month:'long',year:'numeric'}):'';
};
module.exports={MAX_AVATAR_BYTES,avatarUri,profileDraft,canonicalPhone,base64Bytes,makeJpegDataUrl,buildProfileChanges,memberSince};
