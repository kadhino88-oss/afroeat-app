import React from 'react';
import { View, ActivityIndicator, StyleSheet, Platform, Image } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useAuth } from '../../context/AuthContext';
import roleWorkspace from '../../services/roleWorkspace.cjs';

/**
 * =========================================================
 * ASSETS
 * =========================================================
 */

const LOGO_IMAGE = require('../../assets/images/icon.png');

/**
 * =========================================================
 * HELPERS
 * =========================================================
 */

const TabBarLogo = () => {
  return (
    <View style={styles.logoWrap}>
      <Image source={LOGO_IMAGE} style={styles.logoImage} />
    </View>
  );
};

/**
 * =========================================================
 * SCREEN
 * =========================================================
 * Tabs strictement réservés :
 * - au client connecté
 * - ou au visiteur non connecté
 *
 * Tous les autres rôles sont redirigés hors du bloc client.
 */

export default function TabsLayout() {
  const { user, loading, isAuthenticated, role, accountStatus } = useAuth();
  const { t } = useTranslation();

  /**
   * =========================================================
   * LOADING
   * =========================================================
   */

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#EAB02F" />
      </View>
    );
  }

  /**
   * =========================================================
   * REDIRECTION RÔLES NON CLIENTS
   * =========================================================
   */

  const redirectPath = roleWorkspace.accountRedirect({user,loading,isAuthenticated,role,accountStatus});
  if (redirectPath) return <Redirect href={redirectPath} />;

  /**
   * =========================================================
   * TABS CLIENT / VISITEUR
   * =========================================================
   */

  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#EAB02F',
        tabBarInactiveTintColor: '#606D5D',
        // Sur le web, la navigation est dans la barre du haut (WebNavBar).
        tabBarStyle: Platform.OS === 'web' ? { display: 'none' } : styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
        sceneStyle: styles.scene,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('nav.home'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={size}
              color={color}
            />
          ),
          headerTitle: () => <TabBarLogo />,
        }}
      />

      <Tabs.Screen
        name="explore"
        options={{
          title: t('nav.explore'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'search' : 'search-outline'}
              size={size}
              color={color}
            />
          ),
          headerTitle: () => <TabBarLogo />,
        }}
      />

      <Tabs.Screen
        name="orders"
        options={{
          title: t('nav.orders'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'receipt' : 'receipt-outline'}
              size={size}
              color={color}
            />
          ),
          headerTitle: () => <TabBarLogo />,
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: t('nav.profile'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={size}
              color={color}
            />
          ),
          headerTitle: () => <TabBarLogo />,
        }}
      />
    </Tabs>
  );
}

/**
 * =========================================================
 * STYLES
 * =========================================================
 */

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    backgroundColor: '#FBF6EC',
    justifyContent: 'center',
    alignItems: 'center',
  },

  scene: {
    flex: 1,
    backgroundColor: '#FBF6EC',
  },

  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 0,
    // React Navigation computes tab bar height and bottom padding from
    // the device's actual safe-area inset. Fixed values override those
    // calculations and put labels behind the Android gesture bar.
    paddingTop: 8,
    elevation: 16,
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: {
      width: 0,
      height: -2,
    },
  },

  tabBarLabel: {
    fontSize: 11,
    fontWeight: '700',
  },

  logoWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EAB02F',
    overflow: 'hidden',
  },

  logoImage: {
    width: 22,
    height: 22,
    resizeMode: 'contain',
  },
});