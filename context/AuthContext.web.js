import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import serverRolePolicy from '../services/serverRolePolicy.cjs';

import { setUnauthorizedHandler, webSessionTransport } from '../services/apiClient';
import { getMyProfile } from '../services/authService';
import {
  clearAppStorage,
} from '../services/sessionPolicy';

const AuthContext = createContext(null);

/**
 * =========================================================
 * STORAGE
 * =========================================================
 */

const STORAGE_KEYS = {
  user: '@afroeat_user',
  token: '@afroeat_token',
  selectedRole: '@afroeat_selected_role',
};

const AUTH_STORAGE_TIMEOUT_MS = 5000;
const LOGOUT_PENDING='@afroeat_web_logout_pending';
const warnLogout=()=>{ if(typeof window!=='undefined') window.alert('Déconnexion locale effectuée. La révocation serveur n’a pas été confirmée. Réessaie avec une connexion Internet.'); };

const withTimeout = (promise, timeoutMs) => {
  let timeoutId;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new Error('Le stockage de la session ne répond pas.')),
        timeoutMs
      );
    }),
  ]).finally(() => clearTimeout(timeoutId));
};

/**
 * =========================================================
 * HELPERS
 * =========================================================
 */

const normalizeText = (value, fallback = '') => {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
};

const normalizeAccountStatus = (value, role = 'client') => {
  const status = normalizeText(value).toLowerCase();
  const safeRole = serverRolePolicy.serverRole(role);

  if (
    status === 'approved' ||
    status === 'active' ||
    status === 'validated' ||
    status === 'enabled' ||
    status === 'completed'
  ) {
    return safeRole === 'client' ? 'active' : 'approved';
  }

  if (
    status === 'pending' ||
    status === 'pending_approval' ||
    status === 'pending-verification' ||
    status === 'pending_verification' ||
    status === 'under_review' ||
    status === 'in_review' ||
    status === 'review' ||
    status === 'submitted' ||
    status === 'draft'
  ) {
    return 'pending';
  }

  if (
    status === 'rejected' ||
    status === 'refused' ||
    status === 'denied'
  ) {
    return 'rejected';
  }

  if (
    status === 'blocked' ||
    status === 'suspended' ||
    status === 'disabled' ||
    status === 'banned'
  ) {
    return 'blocked';
  }

  return safeRole === 'client' ? 'active' : 'pending';
};

const normalizeOnboardingStatus = (value) => {
  const status = normalizeText(value).toLowerCase();

  if (
    status === 'completed' ||
    status === 'complete' ||
    status === 'done' ||
    status === 'approved'
  ) {
    return 'completed';
  }

  if (
    status === 'pending' ||
    status === 'incomplete' ||
    status === 'draft' ||
    status === 'started'
  ) {
    return 'pending';
  }

  if (status === 'rejected') {
    return 'rejected';
  }

  return '';
};

const normalizeUser = (userData) => {
  if (!userData || typeof userData !== 'object') throw serverRolePolicy.invalidServerRole();

  const role = serverRolePolicy.requireServerRole(userData);

  return {
    ...userData,
    _id: userData?._id || userData?.id || null,
    id: userData?.id || userData?._id || null,
    name: normalizeText(userData?.name || userData?.fullName),
    firstName: normalizeText(userData?.firstName),
    lastName: normalizeText(userData?.lastName),
    email: normalizeText(userData?.email).toLowerCase(),
    phone: normalizeText(userData?.phone),
    address: normalizeText(
      userData?.address ||
        userData?.adresse ||
        userData?.deliveryAddress ||
        userData?.profile?.address
    ),
    role,
    accountStatus: normalizeAccountStatus(
      userData?.accountStatus ||
        userData?.status ||
        userData?.approvalStatus,
      role
    ),
    onboardingStatus: normalizeOnboardingStatus(userData?.onboardingStatus),
  };
};

const getDefaultRouteByRole = (role, accountStatus = 'active') => {
  if (role === 'restaurant') {
    return accountStatus === 'approved'
      ? '/restaurant/RestaurantDashboard'
      : '/auth/pending-approval';
  }

  if (role === 'livreur') {
    return accountStatus === 'approved'
      ? '/livraison'
      : '/auth/pending-approval';
  }

  if (role === 'admin') {
    return '/admin';
  }

  return '/explore';
};

/**
 * =========================================================
 * PROVIDER
 * =========================================================
 */

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [selectedRole, setSelectedRoleState] = useState('client');
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(null);
  const tokenRef = useRef(null);
  const epochRef = useRef(0);

  /**
   * =========================================================
   * INTERNAL RESET
   * =========================================================
   */

  const resetLocalState = useCallback(() => {
    epochRef.current++;
    tokenRef.current = null;
    setUser(null);
    setToken(null);
    setSelectedRoleState('client');
  }, []);

  const clearStoredSession = useCallback(async () => {
    try {
      await clearAppStorage(AsyncStorage);
    } catch (error) {
      console.log('Erreur clearStoredSession:');
    }
  }, []);

  /**
   * =========================================================
   * INIT SESSION
   * =========================================================
   */

  // Force one-time legacy bearer removal; never read or migrate it in the browser.
  const purgeLegacy = useCallback(async () => {
    await withTimeout(AsyncStorage.multiRemove([STORAGE_KEYS.token, STORAGE_KEYS.user]), AUTH_STORAGE_TIMEOUT_MS);
    if ((await withTimeout(AsyncStorage.getAllKeys(), AUTH_STORAGE_TIMEOUT_MS)).includes(STORAGE_KEYS.token)) {
      throw new Error('Suppression ancienne session non confirmée.');
    }
  }, []);
  const hydrateAuth = useCallback(async () => {
    const epoch = ++epochRef.current;
    try {
      setLoading(true);
      setSessionError(null);
      await purgeLegacy();
      if(await AsyncStorage.getItem(LOGOUT_PENDING)) { resetLocalState(); return; }
      const restored = await withTimeout(webSessionTransport.hydrate(), 15000);
      if (epochRef.current !== epoch) return;
      if(!restored){resetLocalState();return;}
      const verified = normalizeUser(restored.user);
      if (!verified?._id || !restored?.token) { resetLocalState(); return; }
      tokenRef.current = restored.token;
      setUser(verified); setToken(restored.token);
      setSelectedRoleState(verified.role);
    } catch(error) {
      if (epochRef.current === epoch) { webSessionTransport.reset(); resetLocalState(); if(error?.code==='AUTH_INVALID_SERVER_ROLE')setSessionError('AUTH_INVALID_SERVER_ROLE'); }
    } finally { setLoading(false); }
  }, [purgeLegacy, resetLocalState]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void hydrateAuth();
    }, 0);
    return () => clearTimeout(timer);
  }, [hydrateAuth]);

  /**
   * =========================================================
   * ACTIONS
   * =========================================================
   */

  const setSelectedRole = useCallback(async (roleValue) => {
    try {
      const safeRole = serverRolePolicy.selectedRole(roleValue);
      if (!safeRole) return false;

      await AsyncStorage.setItem(STORAGE_KEYS.selectedRole, safeRole);
      setSelectedRoleState(safeRole);

      return true;
    } catch (error) {
      console.log('Erreur setSelectedRole:');
      return false;
    }
  }, []);

  const login = useCallback(async (_userData, capability) => {
    const epoch=++epochRef.current;
    setSessionError(null);
    try {
      await purgeLegacy();
      if (!capability || capability !== webSessionTransport.token()) return false;
      const profile=await withTimeout(getMyProfile(capability), 15000);
      if (epochRef.current!==epoch || capability!==webSessionTransport.token()) return false;
      const verified=normalizeUser(profile?.user);
      if (!verified?._id) return false;
      await AsyncStorage.removeItem(LOGOUT_PENDING);
      if(epochRef.current!==epoch || capability!==webSessionTransport.token()) return false;
      tokenRef.current=capability;
      setUser(verified); setToken(capability); setSelectedRoleState(verified.role);
      return true;
    } catch(error) {
      if(epochRef.current===epoch) { webSessionTransport.reset(); resetLocalState(); if(error?.code==='AUTH_INVALID_SERVER_ROLE')setSessionError('AUTH_INVALID_SERVER_ROLE'); }
      return false;
    }
  }, [purgeLegacy, resetLocalState]);

  const updateUser = useCallback(async () => {
    const capability=tokenRef.current, epoch=epochRef.current;
    if(!capability) return false;
    try {
      const profile=await getMyProfile(capability);
      if(epochRef.current!==epoch || capability!==tokenRef.current) return false;
      const verified=normalizeUser(profile?.user);
      if(!verified?._id) return false;
      setUser(verified); setSelectedRoleState(verified.role);
      return true;
    } catch(error) {
      if(epochRef.current===epoch&&capability===tokenRef.current&&error?.code==='AUTH_INVALID_SERVER_ROLE'){webSessionTransport.reset();resetLocalState();setSessionError('AUTH_INVALID_SERVER_ROLE');}
      return false;
    }
  }, [resetLocalState]);

  const endSession = useCallback(async (preserveRecovery) => {
    resetLocalState();
    let stored=false;
    try { await AsyncStorage.setItem(LOGOUT_PENDING,'1'); stored=true; } catch {}
    const revoked=await webSessionTransport.logout();
    try {
      await clearAppStorage({
        getAllKeys:async()=> (await AsyncStorage.getAllKeys()).filter(key=>key!==LOGOUT_PENDING),
        getItem:key=>AsyncStorage.getItem(key),
        multiRemove:keys=>AsyncStorage.multiRemove(keys.filter(key=>key!==LOGOUT_PENDING)),
        removeItem:key=>key===LOGOUT_PENDING?Promise.resolve():AsyncStorage.removeItem(key),
      },{preserveRecovery});
      if(!revoked) await AsyncStorage.setItem(LOGOUT_PENDING,'1');
      else await AsyncStorage.removeItem(LOGOUT_PENDING);
    } catch { stored=false; }
    if(!revoked || !stored) warnLogout();
    return revoked && stored;
  }, [resetLocalState]);
  const logout=useCallback(()=>endSession(true),[endSession]);
  useEffect(() => {
    setUnauthorizedHandler((rejectedCapability) => {
      if (tokenRef.current === rejectedCapability) { resetLocalState(); void clearStoredSession(); }
    });
    return () => setUnauthorizedHandler(null);
  }, [resetLocalState, clearStoredSession]);
  const clearAllLocalAppData=useCallback(()=>endSession(false),[endSession]);

  /**
   * =========================================================
   * DERIVED
   * =========================================================
   */

  const isAuthenticated = useMemo(() => {
    return Boolean(token && serverRolePolicy.hasServerIdentity(user));
  }, [user, token]);

  /**
   * IMPORTANT :
   * - si connecté => on prend SEULEMENT le rôle du user
   * - si non connecté => on utilise selectedRole uniquement pour le flow auth
   */
  const role = useMemo(() => {
    if (isAuthenticated) {
      return serverRolePolicy.serverRole(user?.role);
    }

    return serverRolePolicy.selectedRole(selectedRole)||'client';
  }, [isAuthenticated, user, selectedRole]);

  const accountStatus = useMemo(() => {
    if (isAuthenticated && user) {
      return normalizeAccountStatus(
        user?.accountStatus || user?.status || user?.approvalStatus,
        role
      );
    }

    return role === 'client' ? 'active' : 'pending';
  }, [isAuthenticated, user, role]);

  const onboardingStatus = useMemo(() => {
    return normalizeOnboardingStatus(user?.onboardingStatus);
  }, [user]);

  const isClient = role === 'client';
  const isRestaurant = role === 'restaurant';
  const isDriver = role === 'livreur';
  const isAdmin = role === 'admin';

  const isPendingApproval = useMemo(() => {
    if (!isAuthenticated) return false;
    if (isClient || isAdmin) return false;
    return accountStatus === 'pending';
  }, [isAuthenticated, isClient, isAdmin, accountStatus]);

  const isApproved = useMemo(() => {
    if (!isAuthenticated) return false;
    if (isClient) return true;
    if (isAdmin) return true;
    return accountStatus === 'approved';
  }, [isAuthenticated, isClient, isAdmin, accountStatus]);

  const homeRoute = useMemo(() => {
    if (!isAuthenticated) {
      return '/(tabs)';
    }

    return getDefaultRouteByRole(role, accountStatus);
  }, [isAuthenticated, role, accountStatus]);

  /**
   * =========================================================
   * VALUE
   * =========================================================
   */

  const value = useMemo(() => {
    return {
      user,
      token,
      role,
      selectedRole,
      accountStatus,
      onboardingStatus,
      loading,
      sessionError,
      isAuthenticated,
      isClient,
      isRestaurant,
      isDriver,
      isAdmin,
      isPendingApproval,
      isApproved,
      homeRoute,
      login,
      logout,
      updateUser,
      setSelectedRole,
      refreshAuth: hydrateAuth,
      clearAllLocalAppData,
    };
  }, [
    user,
    token,
    role,
    selectedRole,
    accountStatus,
    onboardingStatus,
    loading,
    sessionError,
    isAuthenticated,
    isClient,
    isRestaurant,
    isDriver,
    isAdmin,
    isPendingApproval,
    isApproved,
    homeRoute,
    login,
    logout,
    updateUser,
    setSelectedRole,
    hydrateAuth,
    clearAllLocalAppData,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * =========================================================
 * HOOK
 * =========================================================
 */

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth doit être utilisé dans AuthProvider');
  }

  return context;
}
