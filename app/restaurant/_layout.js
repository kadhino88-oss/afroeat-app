import React, { useMemo } from 'react';
import { Stack, Redirect, useSegments } from 'expo-router';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import RestaurantOrderAlerts from '../../components/RestaurantOrderAlerts';
import roleWorkspace from '../../services/roleWorkspace.cjs';
import { getRestaurantAreaRedirect } from '../../services/routeGuards';

/**
 * =========================================================
 * HELPERS
 * =========================================================
 */

const normalizeText = (value, fallback = '') => {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
};


const normalizeStatus = (value) => normalizeText(value).toLowerCase();

const isAdminRole = (role) => {
  return (
    role === 'admin' ||
    role === 'administrator' ||
    role === 'superadmin' ||
    role === 'super-admin'
  );
};

const isDriverRole = (role) => {
  return role === 'livreur' || role === 'driver' || role === 'delivery';
};

const getRestaurantStatus = (user) => {
  return normalizeStatus(
    user?.accountStatus ||
      user?.status ||
      user?.approvalStatus ||
      user?.restaurantStatus ||
      ''
  );
};

/**
 * =========================================================
 * LAYOUT
 * =========================================================
 *
 * RÈGLE : les noms déclarés dans Stack.Screen doivent
 * correspondre EXACTEMENT aux fichiers physiques présents
 * dans app/restaurant/
 *
 * Fichiers réels :
 *   RestaurantDashboard.js, restaurant-profile.js
 *   MenuScreen.js, AddMenuItem.js, EditMenuItem.js
 *   restaurant-orders.js, restaurant-analytics.js
 *   restaurant-settings.js, [id].js
 *   restaurant-orders-details/[id].js
 */

export default function RestaurantLayout() {
  const auth = useAuth() || {};
  const segments = useSegments();

  const user = auth.user ?? null;
  const role = auth.role;
  const token = auth.token;
  const loading = Boolean(auth.loading);
  const isAuthenticated = Boolean(auth.isAuthenticated);

  const currentRole = useMemo(() => {
    return roleWorkspace.workspaceRole({isAuthenticated,user,role});
  }, [role, user,isAuthenticated]);

  const currentStatus = useMemo(() => {
    return getRestaurantStatus(user);
  }, [user]);

  const hasValidSession = Boolean(isAuthenticated && token && user?._id);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#084424" />
      </View>
    );
  }

  if(currentRole==='invalid')return <Redirect href="/auth/role"/>;

  // Seule la fiche publique restaurant/[id] est accessible sans compte restaurant :
  // les écrans de gestion (delivery-settings, opening-hours, analytics…) sont protégés.
  const guard = getRestaurantAreaRedirect({
    hasSession: hasValidSession,
    role: currentRole,
    screen: segments[1],
  });
  if (guard === 'login') {
    return (
      <Redirect
        href={{ pathname: '/auth/login', params: { role: 'restaurant' } }}
      />
    );
  }
  if (guard === 'home') {
    return <Redirect href={roleWorkspace.dashboardPath(currentRole,auth.accountStatus||user?.accountStatus)} />;
  }
  if (guard === 'admin') {
    return <Redirect href="/admin" />;
  }
  if (guard === 'livraison') {
    return <Redirect href="/livraison" />;
  }

  // Les visiteurs non connectés peuvent voir la page restaurant/[id]
  if (!hasValidSession) {

    // Si pas de session ET rôle restaurant demandé → login
    if (currentRole === 'restaurant') {
      return (
        <Redirect
          href={{ pathname: '/auth/login', params: { role: 'restaurant' } }}
        />
      );
    }

    // Visiteur → peut voir la page detail [id] uniquement
    return (
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: '#FBF6EC' },
        }}
      >
        <Stack.Screen name="[id]" />
      </Stack>
    );
  }

  if (currentRole !== 'restaurant') {
    // L'administrateur peut gérer le menu d'un restaurant (écrans de menu uniquement).
    const adminMenuScreens = ['MenuScreen', 'AddMenuItem', 'EditMenuItem', '[id]'];
    if (isAdminRole(currentRole) && !adminMenuScreens.includes(segments[1])) {
      return <Redirect href="/admin" />;
    }

    if (isDriverRole(currentRole)) {
      return <Redirect href="/livraison" />;
    }

    // ✅ Les clients (et visiteurs) peuvent accéder à /restaurant/[id]
    // pour voir le menu et commander. On ne redirige PAS.
    // Seules les pages de gestion (dashboard, menu, orders) sont protégées.
    return (
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: '#FBF6EC' },
        }}
      >
        <Stack.Screen name="[id]" />
      </Stack>
    );
  }

  if (
    currentStatus === 'pending' ||
    currentStatus === 'pending_verification' ||
    currentStatus === 'submitted' ||
    currentStatus === 'draft'
  ) {
    return (
      <Redirect
        href={{ pathname: '/auth/pending-approval', params: { role: 'restaurant' } }}
      />
    );
  }

  if (
    currentStatus &&
    currentStatus !== 'approved' &&
    currentStatus !== 'active'
  ) {
    return <Redirect href="/auth/role" />;
  }

  return (
    <View style={styles.shell}>
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        contentStyle: { backgroundColor: '#FBF6EC' },
      }}
    >
      {/* ================================================= */}
      {/* Noms exacts des fichiers physiques dans restaurant/ */}
      {/* ================================================= */}
      <Stack.Screen name="RestaurantDashboard" />
      <Stack.Screen name="restaurant-profile" />
      <Stack.Screen name="restaurant-settings" />
      <Stack.Screen name="delivery-settings" />
      <Stack.Screen name="opening-hours" />
      <Stack.Screen name="restaurant-analytics" />
      <Stack.Screen name="MenuScreen" />
      <Stack.Screen name="AddMenuItem" />
      <Stack.Screen name="EditMenuItem" />
      <Stack.Screen name="restaurant-orders" />
      <Stack.Screen name="restaurant-orders-details/[id]" />
      <Stack.Screen name="[id]" />
    </Stack>
    <RestaurantOrderAlerts token={token} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1 },
  loader: {
    flex: 1,
    backgroundColor: '#FBF6EC',
    justifyContent: 'center',
    alignItems: 'center',
  },
});