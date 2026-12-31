import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, StatusBar, ActivityIndicator, Image, TextInput, Alert, Platform } from 'react-native';
import { router, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import FadeInView from '../../components/FadeInView';
import { useAuth } from '../../context/AuthContext';
import { updateMyProfile } from '../../services/authService';
import { pickPrivateAvatar } from '../../services/profileAvatarService';
import profilePolicy from '../../services/profileEditPolicy.cjs';
import roleWorkspace from '../../services/roleWorkspace.cjs';

const DATE_LOCALE_MAP={fr:'fr-FR',en:'en-US',de:'de-DE',es:'es-ES',it:'it-IT',zh:'zh-CN'};
const shortName=(name)=>String(name||'').trim().split(/\s+/).filter(Boolean).map(word=>word[0]).join('').slice(0,2).toUpperCase()||'?';

export default function InfoScreen({clientOnly=true}={}){
 const auth=useAuth()||{};
 const user=auth.user||null;
 const workspace=roleWorkspace.workspaceRole(auth);
 const workspaceRedirect=clientOnly?roleWorkspace.accountRedirect(auth,{guestAllowed:false}):workspace==='guest'||workspace==='invalid'?'/auth/role':null;
 if(auth.loading)return <View style={styles.loader}><ActivityIndicator size="large" color="#084424"/></View>;
 if(workspaceRedirect)return <Redirect href={workspaceRedirect}/>;
 const draft=profilePolicy.profileDraft(user);
 return <InfoForm key={JSON.stringify([user?._id,draft.name,draft.phone,profilePolicy.avatarUri(user)])} auth={auth} workspace={workspace}/>;
}
function InfoForm({auth,workspace}){
 const {t,i18n}=useTranslation();
 const user=auth.user||null,token=auth.token,updateUser=auth.updateUser;
 const backPath=workspace==='restaurant'?'/restaurant/restaurant-profile':workspace==='livreur'?'/livraison/profile':workspace==='admin'?'/admin':'/(tabs)/profile';
 const name=profilePolicy.profileDraft(user).name, phone=profilePolicy.profileDraft(user).phone, avatar=profilePolicy.avatarUri(user);
 const [draft,setDraft]=useState(()=>({name,phone,avatarDataUrl:undefined}));
 const [saving,setSaving]=useState(false);
 const [picking,setPicking]=useState(false);
 const [failedUri,setFailedUri]=useState(null);
 const [feedback,setFeedback]=useState('');
 const userId=user?._id;
 const pending = draft.name.trim()!==name || draft.phone.trim()!==phone || draft.avatarDataUrl!==undefined;
 const shownAvatar=draft.avatarDataUrl!==undefined?draft.avatarDataUrl:avatar;
 const since=profilePolicy.memberSince(user,DATE_LOCALE_MAP[i18n.language]||i18n.language);
 const handleBack=()=>router.canGoBack()?router.back():router.replace(backPath);
 const handlePick=useCallback(async()=>{
   if(picking||saving)return;
   setPicking(true);setFeedback('');
   try{
    const result=await pickPrivateAvatar();
    if(result!==null){setDraft(old=>({...old,avatarDataUrl:result}));setFailedUri(null);}
   }catch(err){Alert.alert(t('profile.info.uploadErrorTitle'),t(err?.code==='PERMISSION'?'profile.info.permissionRequiredBody':'profile.info.uploadErrorFallback'));}
   finally{setPicking(false);}
 },[picking,saving,t]);
 const handleSave=useCallback(async()=>{
   if(saving||picking||!token)return;
   setFeedback('');
   let changes;
   try { changes=profilePolicy.buildProfileChanges(user,draft); }
   catch(error){setFeedback(t(error?.code==='NAME_INVALID'?'profile.info.nameInvalid':error?.code==='PHONE_INVALID'?'profile.info.phoneInvalid':'profile.info.uploadErrorFallback'));return;}
   if(!Object.keys(changes).length){setDraft(profilePolicy.profileDraft(user));return;}
   setSaving(true);
   try{
    const result=await updateMyProfile(changes,token);
    if(!result?.user?._id||String(result.user._id)!==String(userId))throw Error('Invalid profile');
    const refreshed=await updateUser?.(result.user);
    if(refreshed!==true){
      // The server accepted the edit, but the active profile has not been
      // refreshed; do not present a fabricated local success.
      setFeedback(t('profile.info.savedRefreshNeeded'));return;
    }
    setDraft(profilePolicy.profileDraft(result.user));
    setFailedUri(null);
    Alert.alert(t('common.success'),t('profile.info.profileSaved'));
   }catch{setFeedback(t('profile.info.profileSaveError'));}
   finally{setSaving(false);}
 },[saving,picking,token,user,draft,userId,updateUser,t]);

 return (
  <FadeInView style={styles.container}>
   <StatusBar barStyle="dark-content" backgroundColor="#FBF6EC" />
   <View style={styles.header}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('nav.back')} onPress={handleBack} style={styles.back}><Ionicons name="arrow-back" size={22} color="#0D1C11"/></Pressable>
    <Text accessibilityRole="header" style={styles.title}>{t('profile.info.pageTitle')}</Text><View style={styles.backSpace}/>
   </View>
   <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={styles.avatarSection}>
     <Pressable accessibilityRole="button" accessibilityLabel={t('profile.info.editPhoto')} style={styles.avatarWrap} onPress={handlePick} disabled={picking||saving}>
      {shownAvatar&&shownAvatar!==failedUri?<Image source={{uri:shownAvatar}} style={styles.avatar} onError={()=>setFailedUri(shownAvatar)} />:<View style={styles.fallback}><Text style={styles.initials}>{shortName(name)}</Text></View>}
      <View style={styles.badge}>{picking?<ActivityIndicator color="#FFF" size="small"/>:<Ionicons name="pencil" size={17} color="#FFF"/>}</View>
     </Pressable>
     <Text style={styles.accountName}>{name||t('profile.info.notProvided')}</Text>
     <View style={styles.photoActions}>
      <Pressable style={styles.secondary} accessibilityRole="button" onPress={handlePick} disabled={picking||saving}><Text style={styles.secondaryText}>{t('profile.info.editPhoto')}</Text></Pressable>
      {!!shownAvatar&&<Pressable accessibilityRole="button" disabled={saving||picking} style={styles.secondary} onPress={()=>setDraft(old=>({...old,avatarDataUrl:''}))}><Text style={styles.removeText}>{t('profile.info.removePhoto')}</Text></Pressable>}
     </View>
    </View>
    <View style={styles.card}>
     <Text style={styles.sectionTitle}>{t('profile.info.editDetails')}</Text>
     <Text style={styles.label}>{t('profile.info.fullNameLabel')}</Text>
     <TextInput accessibilityLabel={t('profile.info.fullNameLabel')} style={styles.input} autoComplete="name" value={draft.name} maxLength={120} onChangeText={value=>setDraft(old=>({...old,name:value}))} editable={!saving} />
     <Text style={styles.label}>{t('auth.fields.phone')}</Text>
     <TextInput accessibilityLabel={t('auth.fields.phone')} style={styles.input} autoComplete="tel" keyboardType="phone-pad" placeholder={t('profile.info.notProvided')} value={draft.phone} maxLength={32} onChangeText={value=>setDraft(old=>({...old,phone:value}))} editable={!saving} />
     <Text style={styles.saveHint}>{t('profile.info.saveChangesHint')}</Text>
     {!!feedback&&<Text accessibilityRole="alert" style={styles.feedback}>{feedback}</Text>}
     <Pressable accessibilityRole="button" accessibilityState={{disabled:!pending||saving||picking}} disabled={!pending||saving||picking} onPress={handleSave} style={[styles.save,(!pending||saving||picking)&&styles.disabled]}>
      {saving?<ActivityIndicator color="#FFF"/>:<Text style={styles.saveText}>{t('profile.info.save')}</Text>}
     </Pressable>
    </View>
    <View style={styles.card}>
      <Text style={styles.label}>{t('auth.fields.email')}</Text><Text style={styles.value}>{user?.email||t('profile.info.notProvided')}</Text>
      <Text style={styles.hint}>{t('profile.info.emailVerificationHint')}</Text>
      <View style={styles.separator}/>
      <Text style={styles.label}>{t('profile.info.accountTypeLabel')}</Text><Text style={styles.value}>{t(workspace==='restaurant'?'profile.info.roleRestaurant':workspace==='livreur'?'profile.info.roleLivreur':workspace==='admin'?'profile.info.roleAdmin':'profile.info.roleClient')}</Text>
      <Text style={styles.label}>{t('profile.info.memberSinceLabel')}</Text><Text style={styles.value}>{since||t('profile.info.notProvided')}</Text>
    </View>
    {workspace==='client' ? (
    <Pressable accessibilityRole="button" onPress={()=>router.push('/profile/address')} style={[styles.card,styles.addressCard]}>
      <Ionicons name="location-outline" size={22} color="#084424"/>
      <View style={styles.addressCopy}><Text style={styles.sectionTitle}>{t('profile.info.deliveryAddressLabel')}</Text><Text style={styles.hint}>{user?.address||t('profile.info.manageAddresses')}</Text></View>
      <Ionicons name="chevron-forward" size={20} color="#084424"/>
    </Pressable>
    ) : null}
   </ScrollView>
  </FadeInView>
 );
}
const styles=StyleSheet.create({
 container:{flex:1,backgroundColor:'#FBF6EC'},loader:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#FBF6EC'},
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingTop:Platform.OS==='web'?12:54,paddingBottom:12,borderBottomWidth:1,borderBottomColor:'#E6E0D3'},
 back:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:'#FFFFFF'},backSpace:{width:44},
 title:{fontSize:20,fontWeight:'900',color:'#0D1C11',flexShrink:1,textAlign:'center'},
 content:{paddingHorizontal:16,paddingTop:20,paddingBottom:36,width:'100%',maxWidth:720,alignSelf:'center'},
 avatarSection:{alignItems:'center',paddingBottom:20},avatarWrap:{position:'relative',width:106,height:106,marginBottom:10},
 avatar:{width:106,height:106,borderRadius:53,backgroundColor:'#E8E3D7',borderWidth:2,borderColor:'#D3A844'},
 fallback:{width:106,height:106,borderRadius:53,backgroundColor:'#084424',alignItems:'center',justifyContent:'center'},
 initials:{fontSize:35,fontWeight:'900',color:'#FFFFFF'},badge:{position:'absolute',right:0,bottom:0,width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center',backgroundColor:'#084424',borderWidth:2,borderColor:'#FBF6EC'},
 accountName:{fontSize:20,fontWeight:'800',color:'#0D1C11'},photoActions:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8,marginTop:10},secondary:{minHeight:44,paddingHorizontal:14,alignItems:'center',justifyContent:'center',borderRadius:12,borderWidth:1,borderColor:'#D9D6C8',backgroundColor:'#FFF'},secondaryText:{fontSize:13,fontWeight:'800',color:'#084424'},removeText:{fontSize:13,fontWeight:'800',color:'#B33A28'},
 card:{backgroundColor:'#FFF',padding:18,borderRadius:18,borderWidth:1,borderColor:'#E6E0D3',marginBottom:14},
 sectionTitle:{fontSize:17,fontWeight:'900',color:'#0D1C11',marginBottom:8},label:{fontSize:13,color:'#526152',fontWeight:'800',marginTop:12,marginBottom:6},input:{minHeight:50,borderWidth:1,borderColor:'#D9D6C8',borderRadius:12,paddingHorizontal:12,fontSize:16,color:'#0D1C11',backgroundColor:'#FBF6EC'},
 value:{fontSize:16,fontWeight:'700',color:'#0D1C11',lineHeight:22},hint:{fontSize:13,color:'#526152',lineHeight:19,marginTop:6},saveHint:{fontSize:13,color:'#526152',lineHeight:19,marginTop:12},feedback:{fontSize:13,color:'#B33A28',fontWeight:'700',marginTop:10},save:{marginTop:16,minHeight:50,borderRadius:13,backgroundColor:'#084424',alignItems:'center',justifyContent:'center'},disabled:{opacity:0.48},saveText:{fontSize:16,fontWeight:'900',color:'#FFF'},separator:{height:1,backgroundColor:'#E6E0D3',marginTop:14},
 addressCard:{flexDirection:'row',alignItems:'center',gap:12,minHeight:76},addressCopy:{flex:1,minWidth:0},
});
