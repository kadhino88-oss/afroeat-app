import React, { useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import policies from '../services/extraVerificationPolicy.cjs';
import { createExtraVerificationRequest, listExtraVerificationRequests, revokeExtraVerificationRequest } from '../services/verificationService';

export default function ExtraVerificationRequest({ user, token }) {
  const {t}=useTranslation();
  const [expanded,setExpanded]=useState(false);
  const [country,setCountry]=useState('');
  const [status,setStatus]=useState('');
  const [kind,setKind]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [active,setActive]=useState([]);
  const [listError,setListError]=useState(false);
  const [revokeSelection,setRevokeSelection]=useState('');
  const lock=useRef(false);
  const options=policies.statusOptions(user?.role);
  if(!user?.id||!options.length)return null;
  const kinds=policies.allowedExtraKinds(user.role,status).filter(kind=>!active.some(item=>item.kind===kind));
  const canSubmit=confirmed&&['CH','FR'].includes(country)&&options.includes(status)&&kinds.includes(kind)&&!busy&&!listError;
  const loadActive=async()=>{
    setListError(false);
    try{
      const result=await listExtraVerificationRequests(user.id,token);
      if(result?.success!==true||!Array.isArray(result.items))throw new Error();
      setActive(result.items.filter(item=>policies.allowedExtraKinds(user.role,item?.activityStatus).includes(item?.kind)&&['CH','FR'].includes(item?.activityCountry)&&/^[a-f0-9-]{36}$/.test(String(item?.requestVersion||''))&&Number.isFinite(new Date(item?.expiresAt).getTime())));
    }catch{setActive([]);setListError(true);setRevokeSelection('');}
  };
  const toggle=async()=>{
    if(expanded){setExpanded(false);setRevokeSelection('');return;}
    if(lock.current)return;
    lock.current=true;setExpanded(true);setBusy(true);setMessage('');
    try{await loadActive();}finally{lock.current=false;setBusy(false);}
  };
  const reload=async()=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setRevokeSelection('');
    try{await loadActive();}finally{lock.current=false;setBusy(false);}
  };
  const revoke=async(item)=>{
    if(lock.current||busy||revokeSelection!==item.requestVersion)return;
    lock.current=true;setBusy(true);setMessage('');
    try{
      const result=await revokeExtraVerificationRequest({userId:user.id,kind:item.kind,requestVersion:item.requestVersion,confirm:true},token);
      if(result?.success!==true)throw new Error();
      setMessage(t('verification.extra.revoked'));setRevokeSelection('');
      await loadActive();
    }catch{setMessage(t('verification.extra.revokeError'));setRevokeSelection('');await loadActive();}
    finally{lock.current=false;setBusy(false);}
  };
  const submit=async()=>{
    if(!canSubmit||lock.current)return;
    lock.current=true;setBusy(true);setMessage('');
    try {
      const result=await createExtraVerificationRequest({userId:user.id,kind,activityCountry:country,activityStatus:status,confirm:true},token);
      if(result?.success!==true)throw new Error();
      setMessage(t('verification.extra.sent'));setConfirmed(false);setKind('');
      await loadActive();
    }catch{setMessage(t('verification.extra.error'));}
    finally{lock.current=false;setBusy(false);}
  };
  const option=(value,label,selected,onPress)=>(
    <Pressable key={value} accessibilityRole="radio" accessibilityState={{selected,checked:selected,disabled:busy}} disabled={busy} onPress={onPress}
      style={[styles.option,selected&&styles.selected]}>
      <Text style={selected?styles.selectedText:styles.label}>{label}</Text>
    </Pressable>
  );
  return <View style={styles.box}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}} disabled={busy} onPress={toggle} style={styles.option}>
      <Text style={styles.label}>{t('verification.extra.requestTitle')}</Text>
    </Pressable>
    {expanded&&<>
      <Text style={styles.help}>{t('verification.extra.requestHelp')}</Text>
      <Text style={styles.label}>{t('verification.extra.activeTitle')}</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={reload} style={styles.option}>
        <Text style={styles.label}>{t('verification.extra.refreshList')}</Text>
      </Pressable>
      {listError ? <Text accessibilityRole="alert" style={styles.help}>{t('verification.extra.listError')}</Text>
       : active.length===0 ? <Text style={styles.help}>{t('verification.extra.noneActive')}</Text> : active.map(item=>(
        <View key={item.requestVersion} style={styles.activeCard}>
          <Text style={styles.label}>{t('verification.kind.'+item.kind)}</Text>
          <Text style={styles.help}>{item.activityCountry} · {t('verification.extra.'+item.activityStatus)} · {t('verification.extra.expires')} {new Date(item.expiresAt).toLocaleDateString()}</Text>
          {revokeSelection===item.requestVersion ? <>
            <Text style={styles.help}>{t('verification.extra.revokeNotice')}</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={()=>revoke(item)} style={styles.revokeButton}><Text style={styles.selectedText}>{t('verification.extra.confirmRevoke')}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={()=>setRevokeSelection('')} style={styles.option}><Text style={styles.label}>{t('common.cancel')}</Text></Pressable>
          </> : <Pressable accessibilityRole="button" disabled={busy} onPress={()=>setRevokeSelection(item.requestVersion)} style={styles.option}><Text style={styles.label}>{t('verification.extra.revokeButton')}</Text></Pressable>}
        </View>
      ))}
      <Text style={styles.label}>{t('verification.extra.activityCountry')}</Text>
      <View style={styles.row}>{['CH','FR'].map(code=>option(code,t(code==='CH'?'payouts.countrySwitzerland':'payouts.countryFrance'),country===code,()=>{setCountry(code);setConfirmed(false)}))}</View>
      <Text style={styles.label}>{t('verification.extra.activityStatus')}</Text>
      <View style={styles.row}>{options.map(value=>option(value,t('verification.extra.'+value),status===value,()=>{setStatus(value);setKind('');setConfirmed(false)}))}</View>
      <View style={styles.row}>{kinds.map(value=>option(value,t('verification.kind.'+value),kind===value,()=>{setKind(value);setConfirmed(false)}))}</View>
      <Pressable accessibilityRole="checkbox" accessibilityState={{checked:confirmed,disabled:busy}} disabled={busy} onPress={()=>setConfirmed(v=>!v)} style={styles.option}>
        <Text style={styles.label}>{confirmed?'☑':'☐'} {t('verification.extra.confirm')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!canSubmit} accessibilityState={{disabled:!canSubmit}} onPress={submit} style={[styles.button,!canSubmit&&styles.disabled]}>
        <Text style={styles.selectedText}>{t('verification.extra.requestButton')}</Text>
      </Pressable>
      {!!message&&<Text accessibilityLiveRegion="polite" style={styles.help}>{message}</Text>}
    </>}
  </View>
}
const styles=StyleSheet.create({
 box:{borderTopWidth:1,borderColor:'#E3DECF',marginTop:18,paddingTop:10,gap:8},
 row:{flexDirection:'row',flexWrap:'wrap',gap:8},
 option:{minHeight:44,borderWidth:1,borderColor:'#D6D8D3',borderRadius:10,paddingHorizontal:12,paddingVertical:9,justifyContent:'center'},
 selected:{backgroundColor:'#084424',borderColor:'#084424'},
 label:{color:'#0D1C11',fontWeight:'700',fontSize:14},
 selectedText:{color:'#FFFFFF',fontWeight:'700',fontSize:14},
 help:{color:'#4A5A50',fontSize:13,lineHeight:19},
 button:{minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:'#084424',borderRadius:10,padding:10},
 activeCard:{borderWidth:1,borderColor:'#D6D8D3',borderRadius:10,padding:10,gap:8},
 revokeButton:{minHeight:44,justifyContent:'center',alignItems:'center',backgroundColor:'#8A2412',borderRadius:10,padding:10},
 disabled:{opacity:0.45}
});
