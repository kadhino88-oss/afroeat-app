import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { createNativeSessionTokenStore } from './sessionTokenPolicy.cjs';

const options = {
  keychainService: 'com.bkentreprise.afroeat.session.v2',
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  requireAuthentication: false,
};
const invoke = async (method, ...args) => {
  if (!await SecureStore.isAvailableAsync()) {
    throw new Error('Le stockage sécurisé de la session est indisponible.');
  }
  return method(...args, options);
};
export default createNativeSessionTokenStore({
  storage: AsyncStorage,
  secure: {
    getItem: key => invoke(SecureStore.getItemAsync,key),
    setItem: (key,value) => invoke(SecureStore.setItemAsync,key,value),
    removeItem: key => invoke(SecureStore.deleteItemAsync,key),
  },
  createInstallationId: () => Crypto.randomUUID(),
});
