// The same-origin HttpOnly BFF owns Web auth. This defensive adapter only
// purges legacy plaintext and refuses browser token read/write/restore.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWebSessionTokenStore } from './sessionTokenPolicy.cjs';
export default createWebSessionTokenStore(AsyncStorage);
