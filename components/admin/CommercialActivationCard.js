import React, {useEffect, useRef, useState} from 'react';
import {View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator} from 'react-native';
import {getTwoFactorStatus, activateAdminRestaurantCommercially} from '../../services/adminService';
import policy from '../../services/commercialActivationUI.cjs';

const hostname=()=>typeof window!=='undefined'?String(window.location?.hostname||''):'';
const formatUtc=value=>value.replace('T',' ').replace('.000Z',' UTC').replace('Z',' UTC');
export default function CommercialActivationCard({restaurant,restaurantId,adminUser,isAuthenticated,token,onActivated,onReload}){
  const allowed=policy.mayUseCommercialActivation({hostname:hostname(),restaurantId,isAuthenticated,user:adminUser,token});
  if(!allowed)return null;
  const identity=restaurantId+':'+token;
  // React remounts this panel when the identity changes: no stale challenge,
  // previous merchant state, or outstanding request survives logout/navigation.
  return <CommercialActivationPanel key={identity} identity={identity} restaurant={restaurant}
    restaurantId={restaurantId} token={token} onActivated={onActivated} onReload={onReload}/>;
}
function CommercialActivationPanel({identity,restaurant,restaurantId,token,onActivated,onReload}){
  const allowed=true;
  const mounted=useRef(false);
  const sending=useRef(false);
  const [mfa,setMfa]=useState(null);
  const [confirming,setConfirming]=useState(false);
  const [code,setCode]=useState('');
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState(null);
  const [stamp,setStamp]=useState(null);
  useEffect(()=>{
    let active=true;mounted.current=true;
    getTwoFactorStatus(token).then(result=>{
      if(active&&mounted.current)setMfa({identity,result});
    }).catch(()=>{if(active&&mounted.current)setMfa({identity,result:null});});
    return ()=>{active=false;mounted.current=false;};
  },[identity,token]);
  const verifiedMfa=mfa?.identity===identity?mfa.result:null;
  const serverState=policy.activationPresentation(restaurant);
  const confirmedState=stamp?.identity===identity?policy.activationPresentation({commercialActivationState:'activated',commercialActivatedAt:stamp.date}):null;
  const presentation=confirmedState?.state==='activated'&&serverState.state==='not_activated'?confirmedState:serverState;
  const uncertain=feedback?.identity===identity&&feedback.uncertain===true;
  const ready=policy.mayPrepareActivation({allowed,mfa:verifiedMfa,restaurant,presentation});
  const canSubmit=policy.maySubmitActivation({allowed,mfa:verifiedMfa,restaurant,presentation,confirming,code,busy,uncertain});
  const submit=async()=>{
    if(!canSubmit||sending.current||!mounted.current)return;
    sending.current=true;setBusy(true);setFeedback(null);
    const freshCode=code;setCode('');
    try {
      const result=policy.acceptedActivationResponse(await activateAdminRestaurantCommercially(restaurantId,freshCode,token));
      if(!mounted.current)return;
      setStamp({identity,date:result.date});setConfirming(false);
      setFeedback({identity,message:result.created?'Première activation enregistrée par le serveur.':'Activation déjà enregistrée : la date initiale est conservée.',uncertain:false});
      onActivated?.(result.date);
    }catch(error){
      if(!mounted.current)return;
      const failure=policy.activationFailure(error);setFeedback({identity,...failure});
      if(failure.uncertain)setConfirming(false);
    }finally{if(mounted.current){sending.current=false;setBusy(false);}}
  };
  const reload=async()=>{
    if(sending.current||!mounted.current)return;
    try{
      const fresh=policy.activationPresentation(await onReload?.());
      if(!mounted.current)return;
      if(fresh.state==='not_activated'||fresh.state==='activated'){
        if(fresh.state==='activated')setStamp({identity,date:fresh.date});
        setFeedback(null);setConfirming(false);setCode('');
      }
    }catch{/* Remain locked until a new verified server response. */}
  };
  return <View style={styles.card} accessibilityLabel="Activation commerciale du commerce">
    <Text style={styles.title}>Activation commerciale AFROEAT</Text>
    {presentation.state==='activated'?<>
      <Text style={styles.status}>Première activation enregistrée</Text>
      <Text style={styles.text}>Date immuable : {formatUtc(presentation.date)}</Text>
      <Text style={styles.text}>Fin de la période à 2,5 % : {formatUtc(presentation.expiry)}</Text>
      <Text style={styles.text}>{presentation.introductory?'Période de lancement en cours.':'Période de lancement terminée.'} Une fermeture ne réinitialise pas la date. La prise de commandes reste soumise aux autorisations et vérifications du serveur.</Text>
    </>:presentation.state==='invalid'?<>
      <Text style={styles.warning}>État non confirmé</Text>
      <Text style={styles.text}>La date est absente de la réponse officielle ou incohérente. Rechargez la fiche; ne créez pas de nouvelle date.</Text>
    </>:<>
      <Text style={styles.warning}>Non activé commercialement</Text>
      <Text style={styles.text}>La mise en ligne d’une fiche ne déclenche pas le tarif de lancement. Les 30 jours à 2,5 % commencent seulement après la première activation validée par le serveur.</Text>
      {!verifiedMfa?.success||!verifiedMfa?.enabled||!verifiedMfa?.available?<Text style={styles.text}>{mfa?'Double authentification non confirmée : action verrouillée.':'Vérification de la double authentification…'}</Text>:!ready?<Text style={styles.text}>Le commerce et le compte propriétaire doivent être ouverts, actifs et vérifiés.</Text>:!confirming&&!uncertain?<Pressable accessibilityRole="button" style={styles.button} onPress={()=>{setConfirming(true);setCode('');setFeedback(null);}}>
        <Text style={styles.buttonText}>Préparer l’activation commerciale</Text>
      </Pressable>:null}
      {ready&&confirming&&!uncertain?<>
        <Text style={styles.warning}>Confirmation requise</Text>
        <Text style={styles.text}>Cette action enregistre définitivement la première date commerciale et peut rendre ce commerce commandable si tous les verrous LIVE et versements sont autorisés. Vérifiez l’accord du commerce avant de confirmer.</Text>
        <TextInput accessibilityLabel="Code MFA à six chiffres" placeholder="Code MFA à six chiffres" value={code}
          onChangeText={value=>setCode(value.replace(/\D/g,'').slice(0,6))} secureTextEntry keyboardType="numeric"
          autoComplete="off" autoCorrect={false} textContentType="oneTimeCode" maxLength={6} editable={!busy} style={styles.input}/>
        <Pressable accessibilityRole="button" accessibilityState={{disabled:!canSubmit,busy}} disabled={!canSubmit}
          style={[styles.button,!canSubmit&&styles.disabled]} onPress={submit}>
          {busy?<ActivityIndicator color="#fff"/>:<Text style={styles.buttonText}>Confirmer l’activation commerciale</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={()=>{setConfirming(false);setCode('');}} style={styles.cancel}>
          <Text style={styles.cancelText}>Annuler sans activer</Text>
        </Pressable>
      </>:null}
    </>}
    {feedback?.identity===identity?<Text accessibilityRole="alert" style={styles.text}>{feedback.message}</Text>:null}
    {(uncertain||presentation.state==='invalid')?<Pressable accessibilityRole="button" style={styles.cancel} onPress={reload}><Text style={styles.cancelText}>Recharger la fiche</Text></Pressable>:null}
  </View>;
}

const styles=StyleSheet.create({
 card:{backgroundColor:'#fff',borderRadius:16,borderWidth:1,borderColor:'#d9e2d5',padding:16,gap:10,marginBottom:14},
 title:{fontSize:18,fontWeight:'800',color:'#084424'},status:{fontSize:16,fontWeight:'800',color:'#084424'},warning:{fontSize:16,fontWeight:'800',color:'#8a310c'},
 text:{fontSize:14,lineHeight:21,color:'#263c2e'},input:{borderWidth:1,borderColor:'#52725c',borderRadius:10,padding:12,minHeight:44,color:'#102218',backgroundColor:'#fff'},
 button:{backgroundColor:'#084424',borderRadius:10,minHeight:44,padding:12,alignItems:'center',justifyContent:'center'},buttonText:{color:'#fff',fontWeight:'800',textAlign:'center'},
 disabled:{opacity:0.5},cancel:{minHeight:44,justifyContent:'center',alignItems:'center',padding:8},cancelText:{color:'#084424',textDecorationLine:'underline',fontWeight:'700'},
});
