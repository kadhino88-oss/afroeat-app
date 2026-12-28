import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Platform } from 'react-native';
import policy from './profileEditPolicy.cjs';

// Private avatar: use only the chosen URI. No public upload, no multipart,
// no Android library-wide permission. The server validates the data URI.
export const pickPrivateAvatar = async () => {
  if (Platform.OS === 'ios') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission?.granted) throw Object.assign(new Error('PERMISSION'), {code:'PERMISSION'});
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true, aspect: [1,1], quality: 1,
  });
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset?.uri) return null;
  for (const [side,compress] of [[512,0.72],[384,0.60],[256,0.45]]) {
    const width=Number(asset.width),height=Number(asset.height);
    const resize=height>width ? {height:side} : {width:side};
    const out=await ImageManipulator.manipulateAsync(asset.uri,[{resize}],{
      compress,format:ImageManipulator.SaveFormat.JPEG,base64:true,
    });
    const data=policy.makeJpegDataUrl(out?.base64);
    if(data)return data;
  }
  throw Object.assign(new Error('AVATAR_INVALID'), {code:'AVATAR_INVALID'});
};
