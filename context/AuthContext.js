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

import { setUnauthorizedHandler } from '../services/apiClient';
import { getMyProfile, revokeNativeSession } from '../services/authService';
import sessionTokenStore from '../services/sessionTokenStore';
import {
  clearSessionStorage,
  finishSessionLogout,
  classifyRevalidationError,
  failClosedSignOut,
  serializeCachedIdentity,
} from '../services/sessionPolicy';

const AuthContext = createContext(null);

/**
 * =========================================================
 * STORAGE
 * =========================================================
 */

const STORAGE_KEYS = {
  user: '@afroeat_user',
  selectedRole: '@afroeat_selected_role',
};

const AUTH_STORAGE_TIMEOUT_MS = 5000;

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

const normalizeToken = (token) => {
  return typeof token === 'string' ? token.trim() : '';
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
  const sessionEpochRef = useRef(0);
  const logoutPromiseRef = useRef(null);
  const [lastLogoutResult, setLastLogoutResult] = useState(null);

  /**
   * =========================================================
   * INTERNAL RESET
   * =========================================================
   */

  const resetLocalState = useCallback(() => {
    sessionEpochRef.current += 1;
    tokenRef.current = null;
    setUser(null);
    setToken(null);
    setSelectedRoleState('client');
  }, []);

  const clearStoredSession = useCallback(() => {
    return clearSessionStorage(AsyncStorage, sessionTokenStore);
  }, []);

  /**
   * =========================================================
   * INIT SESSION
   * =========================================================
   */

  // Do not grant access from an editable cached role/profile. A restored
  // session is usable only after /users/me has authenticated this token.
  const revalidateSession = useCallback(
    async (sessionToken, snapshot, epoch) => {
      try {
        const profile = await withTimeout(getMyProfile(sessionToken), 8000);
        if (sessionEpochRef.current !== epoch || tokenRef.current !== sessionToken) return;
        const verified = normalizeUser(profile?.user);
        if (!verified?._id) throw new Error('Profil de session invalide.');
        // Only after a successful server profile check may a legacy native
        // JWT move to the OS vault. Readback + legacy purge must complete.
        await sessionTokenStore.confirmRestored(snapshot);
        if (sessionEpochRef.current !== epoch || tokenRef.current !== sessionToken) return;
        await AsyncStorage.multiSet([
          [STORAGE_KEYS.user, serializeCachedIdentity(verified)],
          [STORAGE_KEYS.selectedRole, verified.role],
        ]);
        if (sessionEpochRef.current !== epoch || tokenRef.current !== sessionToken) return;
        setUser(verified);
        setToken(sessionToken);
        setSelectedRoleState(verified.role);
      } catch (error) {
        if (sessionEpochRef.current !== epoch || tokenRef.current !== sessionToken) return;
        // A network failure yields guest mode, not a locally trusted account.
        // Keep cached data for a later validated restart, but clear rejected tokens.
        if (error?.code==='AUTH_INVALID_SERVER_ROLE') {
          await failClosedSignOut({reset:resetLocalState,clear:clearStoredSession});
          setSessionError('AUTH_INVALID_SERVER_ROLE');
        } else if (classifyRevalidationError(error) === 'unauthorized') {
          await failClosedSignOut({reset: resetLocalState, clear: clearStoredSession});
        } else {
          resetLocalState();
        }
      }
    },
    [clearStoredSession, resetLocalState]
  );

  const hydrateAuth = useCallback(async () => {
    if (logoutPromiseRef.current) await logoutPromiseRef.current;
    const epoch = ++sessionEpochRef.current;
    try {
      setLoading(true);
      setSessionError(null);
      const [entries, snapshot] = await withTimeout(Promise.all([
        AsyncStorage.multiGet([STORAGE_KEYS.user, STORAGE_KEYS.selectedRole]),
        sessionTokenStore.read(),
      ]), AUTH_STORAGE_TIMEOUT_MS);
      if (sessionEpochRef.current !== epoch) return;

      const storedUser = entries[0]?.[1];
      const storedSelectedRole = entries[1]?.[1];
      const safeSelectedRole = serverRolePolicy.selectedRole(storedSelectedRole)||'client';
      setSelectedRoleState(safeSelectedRole);

      if (!storedUser || !snapshot?.token) {
        resetLocalState();
        if (snapshot?.token) void clearStoredSession().catch(() => {});
        return;
      }

      let parsedUser = null;
      try { parsedUser = JSON.parse(storedUser); }
      catch {
        resetLocalState();
        void clearStoredSession().catch(() => {});
        return;
      }
      const cachedId=parsedUser?._id||parsedUser?.id;
      const safeToken = normalizeToken(snapshot.token);
      if (typeof cachedId!=='string' || !cachedId.trim() || !safeToken) {
        resetLocalState();
        void clearStoredSession().catch(() => {});
        return;
      }

      await AsyncStorage.setItem(STORAGE_KEYS.user, serializeCachedIdentity({_id:cachedId}));
      if (sessionEpochRef.current !== epoch) return;
      tokenRef.current = safeToken;
      // Never trust the cached identity/role or expose a migration candidate
      // to route guards before verification and secure persistence.
      await revalidateSession(safeToken, snapshot, epoch);
    } catch {
      if (sessionEpochRef.current === epoch) {
        // Inaccessible vault or interrupted migration: remain guest. Do not
        // destroy the legacy candidate merely because a secure write failed.
        resetLocalState();
      }
    } finally {
      setLoading(false);
    }
  }, [clearStoredSession, resetLocalState, revalidateSession]);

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

  const login = useCallback(async (userData, tokenData) => {
    if (logoutPromiseRef.current) await logoutPromiseRef.current;
    let safeUser;
    try{safeUser=normalizeUser(userData);}catch{setSessionError('AUTH_INVALID_SERVER_ROLE');return false;}
    const safeToken = normalizeToken(tokenData);
    if (!safeUser?._id || !safeToken) return false;
    resetLocalState();
    setSessionError(null);
    const epoch = sessionEpochRef.current;
    try {
      const profile=await withTimeout(getMyProfile(safeToken),8000);
      if(sessionEpochRef.current!==epoch)return false;
      const verified=normalizeUser(profile?.user);
      if(verified._id!==safeUser._id||verified.role!==safeUser.role)throw serverRolePolicy.invalidServerRole();
      const safeRole=verified.role;
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.user, serializeCachedIdentity(verified)],
        [STORAGE_KEYS.selectedRole, safeRole],
      ]);
      if (sessionEpochRef.current !== epoch) return false;
      await sessionTokenStore.persistVerified(safeToken);
      if (sessionEpochRef.current !== epoch) return false;
      tokenRef.current = safeToken;
      setUser(verified);
      setToken(safeToken);
      setSelectedRoleState(safeRole);
      setLastLogoutResult(null);
      return true;
    } catch(error) {
      if (sessionEpochRef.current === epoch) {
        resetLocalState();
        await clearStoredSession().catch(() => {});
        if(error?.code==='AUTH_INVALID_SERVER_ROLE')setSessionError('AUTH_INVALID_SERVER_ROLE');
      }
      return false;
    }
  }, [clearStoredSession, resetLocalState]);

  const updateUser = useCallback(async () => {
    const sessionToken=tokenRef.current, epoch=sessionEpochRef.current;
    if(!sessionToken)return false;
    try{
      const profile=await getMyProfile(sessionToken);
      if(epoch!==sessionEpochRef.current||sessionToken!==tokenRef.current)return false;
      const verified=normalizeUser(profile?.user);
      if(!verified?._id)throw serverRolePolicy.invalidServerRole();
      await AsyncStorage.multiSet([
        [STORAGE_KEYS.user,serializeCachedIdentity(verified)],
        [STORAGE_KEYS.selectedRole,verified.role],
      ]);
      if(epoch!==sessionEpochRef.current||sessionToken!==tokenRef.current)return false;
      setUser(verified);setSelectedRoleState(verified.role);setSessionError(null);
      return true;
    }catch(error){
      if(epoch===sessionEpochRef.current&&sessionToken===tokenRef.current&&error?.code==='AUTH_INVALID_SERVER_ROLE'){
        await failClosedSignOut({reset:resetLocalState,clear:clearStoredSession});
        setSessionError('AUTH_INVALID_SERVER_ROLE');
      }
      return false;
    }
  },[resetLocalState,clearStoredSession]);

  // Lock the in-memory session immediately. Native invalidates its installation
  // marker, attempts server revocation and always purges both token stores.
  // Web remains unchanged until the same-origin BFF rollout.
  const logout = useCallback((options = {}) => {
    if (logoutPromiseRef.current) return logoutPromiseRef.current;
    const previousToken = tokenRef.current;
    resetLocalState();
    const run = (async () => {
      const result = await finishSessionLogout({
        storage: AsyncStorage,
        tokenStore: sessionTokenStore,
        token: previousToken,
        revoke: revokeNativeSession,
        serverRejected: options.serverRejected === true,
        options: {preserveRecovery: options.preserveRecovery !== false},
      });
      setLastLogoutResult(result);
      return result.localCleared && result.remoteRevocation !== 'unconfirmed';
    })();
    logoutPromiseRef.current = run;
    void run.finally(() => {
      if (logoutPromiseRef.current === run) logoutPromiseRef.current = null;
    });
    return run;
  }, [resetLocalState]);

  useEffect(() => {
    setUnauthorizedHandler((rejectedToken) => {
      if (tokenRef.current === rejectedToken) logout({serverRejected: true});
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const clearAllLocalAppData = useCallback(async () => {
    const pending = logoutPromiseRef.current;
    if (!pending) return logout({preserveRecovery:false});
    const prior = await pending;
    const full = await logout({preserveRecovery:false});
    return prior && full;
  }, [logout]);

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
      lastLogoutResult,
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
    lastLogoutResult,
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
