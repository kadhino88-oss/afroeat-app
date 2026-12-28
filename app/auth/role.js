import React, { useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  StatusBar,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import FadeInView from '../../components/FadeInView';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';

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

const normalizeText = (value, fallback = '') => {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
};

const normalizeRole = (value) => {
  const role = normalizeText(value, 'client').toLowerCase();

  if (
    role === 'restaurant' ||
    role === 'resto' ||
    role === 'partner_restaurant'
  ) {
    return 'restaurant';
  }

  if (
    role === 'livreur' ||
    role === 'driver' ||
    role === 'delivery' ||
    role === 'courier'
  ) {
    return 'livreur';
  }

  if (
    role === 'admin' ||
    role === 'administrator' ||
    role === 'superadmin' ||
    role === 'super-admin' ||
    role === 'ops'
  ) {
    return 'admin';
  }

  return 'client';
};

const normalizeAccountStatus = (value, role = 'client') => {
  const status = normalizeText(value).toLowerCase();
  const safeRole = normalizeRole(role);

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

const getRedirectRouteBySession = (user, authRole, authHomeRoute) => {
  const safeRole = normalizeRole(authRole || user?.role);
  const safeStatus = normalizeAccountStatus(
    user?.accountStatus || user?.status || user?.approvalStatus,
    safeRole
  );

  if (safeRole === 'restaurant') {
    return safeStatus === 'approved'
      ? '/restaurant/RestaurantDashboard'
      : '/auth/pending-approval';
  }

  if (safeRole === 'livreur') {
    return safeStatus === 'approved'
      ? '/livraison'
      : '/auth/pending-approval';
  }

  if (safeRole === 'admin') {
    return '/admin';
  }

  return authHomeRoute || '/explore';
};

const ROLE_CARDS = [
  {
    id: 'client',
    title: 'Client',
    subtitle: 'Commander sur AFROEAT',
    description:
      'Découvre les restaurants, ajoute au panier, commande facilement et suis tes livraisons.',
    iconType: 'ionicons',
    iconName: 'restaurant-outline',
    accent: '#EAB02F',
    soft: '#F3E7CA',
    dark: '#301904',
  },
  {
    id: 'restaurant',
    title: 'Restaurant partenaire',
    subtitle: 'Piloter ton activité',
    description:
      'Gère ton menu, tes commandes, ton activité et ton espace partenaire AFROEAT.',
    iconType: 'material',
    iconName: 'storefront-outline',
    accent: '#084424',
    soft: '#E3F0E8',
    dark: '#084424',
  },
  {
    id: 'livreur',
    title: 'Livreur',
    subtitle: 'Gérer tes missions',
    description:
      'Accède à tes missions, à ton suivi terrain, à tes statuts de livraison et à ton activité.',
    iconType: 'ionicons',
    iconName: 'bicycle-outline',
    accent: '#C8331A',
    soft: '#F3E7CA',
    dark: '#C8331A',
  },
];

/**
 * =========================================================
 * SCREEN
 * =========================================================
 */

export default function RoleSelectionScreen() {
  const { t } = useTranslation();
  const auth = useAuth() || {};

  const loading = Boolean(auth.loading);
  const isAuthenticated = Boolean(auth.isAuthenticated);
  const user = auth.user ?? null;
  const authRole = auth.role;
  const homeRoute = auth.homeRoute;
  const setSelectedRole = auth.setSelectedRole;
  const logout = auth.logout;

  const headline = useMemo(
    () => ({
      title: t('auth.headline.title'),
      subtitle: t('auth.headline.subtitle'),
      description: t('auth.headline.description'),
    }),
    [t]
  );

  useEffect(() => {
    if (!loading && isAuthenticated && user?._id) {
      router.replace(getRedirectRouteBySession(user, authRole, homeRoute));
    }
  }, [loading, isAuthenticated, user, authRole, homeRoute]);

  const renderRoleIcon = useCallback((item) => {
    if (item.iconType === 'material') {
      return (
        <MaterialCommunityIcons
          name={item.iconName}
          size={26}
          color={item.accent}
        />
      );
    }

    return <Ionicons name={item.iconName} size={26} color={item.accent} />;
  }, []);

  const handleLogin = useCallback(
    async (role) => {
      try {
        if (typeof setSelectedRole === 'function') {
          await setSelectedRole(role);
        }
      } catch (error) {
        console.log('Erreur handleLogin role:', error);
      } finally {
        router.push({
          pathname: '/auth/login',
          params: { role },
        });
      }
    },
    [setSelectedRole]
  );

  const handleRegister = useCallback(
    async (role) => {
      try {
        if (typeof setSelectedRole === 'function') {
          await setSelectedRole(role);
        }
      } catch (error) {
        console.log('Erreur handleRegister role:', error);
      }

      if (role === 'client') {
        router.push('/auth/register-client');
        return;
      }

      if (role === 'restaurant') {
        // Les comptes restaurant ne se créent pas en libre-service : candidature puis validation.
        router.push('/partner-apply');
        return;
      }

      // Livreur : candidature puis invitation (le livreur crée lui-même son compte).
      router.push('/courier-apply');
    },
    [setSelectedRole]
  );

  const handleSwitchAccount = useCallback(async () => {
    if (typeof logout === 'function') {
      await logout();
    }
  }, [logout]);

  if (loading) {
    return (
      <View style={styles.loader}>
        <StatusBar barStyle="dark-content" backgroundColor="#F2ECE0" />
        <View style={styles.loaderLogoWrap}>
          <Image source={LOGO_IMAGE} style={styles.loaderLogo} resizeMode="cover" />
        </View>
        <ActivityIndicator size="large" color="#EAB02F" />
        <Text style={styles.loaderText}>{t('auth.role.loadingSpace')}</Text>
      </View>
    );
  }

  if (isAuthenticated && user?._id) {
    return (
      <View style={styles.loader}>
        <StatusBar barStyle="dark-content" backgroundColor="#F2ECE0" />
        <View style={styles.loaderLogoWrap}>
          <Image source={LOGO_IMAGE} style={styles.loaderLogo} resizeMode="cover" />
        </View>
        <ActivityIndicator size="large" color="#EAB02F" />
        <Text style={styles.loaderText}>{t('auth.role.openingSpace')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={handleSwitchAccount}
          style={styles.switchAccountButton}
        >
          <Text style={styles.switchAccountText}>Utiliser un autre compte</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FadeInView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#F2ECE0" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        bounces={false}
      >
        <View style={styles.heroGlowOne} />
        <View style={styles.heroGlowTwo} />

        <View style={styles.heroCard}>
          <View style={styles.logoWrap}>
            <Image source={LOGO_IMAGE} style={styles.logo} resizeMode="cover" />
          </View>

          <View style={styles.brandBadge}>
            <Text style={styles.brandBadgeText}>AFROEAT</Text>
          </View>

          <Text style={styles.title}>{headline.title}</Text>
          <Text style={styles.subtitle}>{headline.subtitle}</Text>
          <Text style={styles.description}>{headline.description}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/explore')} style={({ pressed }) => [styles.guestButton, pressed && styles.buttonPressed]}>
            <Ionicons name="compass-outline" size={20} color="#FFFFFF" />
            <Text style={styles.guestButtonText}>{t('auth.role.exploreAsGuest')}</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.guestHint}>{t('auth.role.exploreAsGuestHint')}</Text>

        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('auth.role.chooseSpace')}</Text>
            <Text style={styles.sectionSubtitle}>
              {t('auth.role.chooseSpaceSubtitle')}
            </Text>
          </View>

          {ROLE_CARDS.map((item) => (
            <View key={item.id} style={styles.roleCard}>
              <View
                style={[
                  styles.roleIconWrap,
                  {
                    backgroundColor: item.soft,
                    borderColor: `${item.accent}22`,
                  },
                ]}
              >
                {renderRoleIcon(item)}
              </View>

              <View style={styles.roleTextWrap}>
                <Text style={styles.roleTitle}>{t(`auth.roleCards.${item.id}.title`, item.title)}</Text>
                <Text style={[styles.roleSubtitle, { color: item.dark }]}>
                  {t(`auth.roleCards.${item.id}.subtitle`, item.subtitle)}
                </Text>
                <Text style={styles.roleDescription}>{t(`auth.roleCards.${item.id}.description`, item.description)}</Text>

                <View style={styles.actionsRow}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.primaryButton,
                      { backgroundColor: item.accent },
                      pressed && styles.buttonPressed,
                    ]}
                    onPress={() => handleLogin(item.id)}
                  >
                    <Ionicons
                      name="log-in-outline"
                      size={16}
                      color="#FFFFFF"
                      style={styles.primaryButtonIcon}
                    />
                    <Text style={styles.primaryButtonText}>{t('auth.login.title')}</Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.secondaryButton,
                      pressed && styles.buttonPressed,
                    ]}
                    onPress={() => handleRegister(item.id)}
                  >
                    <Text style={styles.secondaryButtonText}>{t('auth.role.register')}</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
        </View>

      </ScrollView>
    </FadeInView>
  );
}

export function ErrorBoundary({ error, retry }) {
  const message = __DEV__
    ? String(error?.message || error || 'Erreur inconnue')
    : 'Réessaie dans un instant ou retourne à l’accueil.';

  return (
    <View style={styles.errorScreen}>
      <StatusBar barStyle="dark-content" backgroundColor="#F2ECE0" />
      <View style={styles.errorCard}>
        <View style={styles.errorIconWrap}>
          <Ionicons name="alert-circle-outline" size={28} color="#C8331A" />
        </View>
        <Text style={styles.errorTitle}>L’espace de connexion ne s’est pas chargé</Text>
        <Text style={styles.errorMessage}>{message}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={styles.errorRetryButton}
        >
          <Text style={styles.errorRetryText}>Réessayer</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.replace('/')}
          style={styles.errorHomeButton}
        >
          <Text style={styles.errorHomeText}>Retour à l’accueil</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * =========================================================
 * STYLES
 * =========================================================
 */

const styles = StyleSheet.create({
  errorScreen: {
    flex: 1,
    minHeight: '100%',
    backgroundColor: '#F2ECE0',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  errorCard: {
    width: '100%',
    maxWidth: 440,
    padding: 28,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    shadowColor: '#0D1C11',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  errorIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#F8E1DD',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  errorTitle: {
    color: '#0D1C11',
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 10,
  },
  errorMessage: {
    color: '#606D5D',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 20,
  },
  errorRetryButton: {
    width: '100%',
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: '#084424',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorRetryText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  errorHomeButton: { paddingVertical: 14, paddingHorizontal: 12 },
  errorHomeText: { color: '#084424', fontWeight: '800', fontSize: 14 },
  switchAccountButton: {
    marginTop: 20,
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D8D0BE',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  switchAccountText: { color: '#084424', fontWeight: '800', fontSize: 14 },
  screen: {
    flex: 1,
    backgroundColor: '#F2ECE0',
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 48,
  },

  loader: {
    flex: 1,
    backgroundColor: '#F2ECE0',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },

  loaderLogoWrap: {
    width: 84,
    height: 84,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#F3E7CA',
    borderWidth: 1,
    borderColor: '#F3E7CA',
    marginBottom: 18,
  },

  loaderLogo: {
    width: '100%',
    height: '100%',
  },

  loaderText: {
    marginTop: 14,
    color: '#606D5D',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },

  heroGlowOne: {
    position: 'absolute',
    top: 10,
    right: -20,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(212,160,23,0.10)',
  },

  heroGlowTwo: {
    position: 'absolute',
    top: 160,
    left: -25,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(31,111,67,0.08)',
  },

  guestButton: { marginTop: 20, minHeight: 48, alignSelf: 'stretch', paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#084424', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  guestButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', flexShrink: 1, textAlign: 'center' },
  guestHint: { marginTop: 8, textAlign: 'center', fontSize: 12, color: '#606D5D', lineHeight: 18 },
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingVertical: 24,
    paddingHorizontal: 18,
    marginBottom: 26,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },

  logoWrap: {
    width: 90,
    height: 90,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: '#F3E7CA',
    borderWidth: 1,
    borderColor: '#F3E7CA',
    marginBottom: 14,
  },

  logo: {
    width: '100%',
    height: '100%',
  },

  brandBadge: {
    backgroundColor: '#084424',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 16,
  },

  brandBadgeText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },

  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#0D1C11',
    marginBottom: 10,
    letterSpacing: 0.2,
    textAlign: 'center',
  },

  subtitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0D1C11',
    lineHeight: 25,
    marginBottom: 10,
    textAlign: 'center',
  },

  description: {
    fontSize: 14,
    color: '#606D5D',
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 18,
  },

  heroStatsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-between',
  },

  heroStatCard: {
    flex: 1,
    backgroundColor: '#F2ECE0',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: '#F3E7CA',
  },

  heroStatValue: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0D1C11',
    marginBottom: 4,
  },

  heroStatLabel: {
    fontSize: 11,
    color: '#606D5D',
    fontWeight: '700',
    textTransform: 'uppercase',
  },

  section: {
    marginBottom: 24,
  },

  sectionHeader: {
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0D1C11',
    marginBottom: 6,
  },

  sectionSubtitle: {
    fontSize: 13,
    color: '#606D5D',
    lineHeight: 20,
  },

  roleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },

  roleIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    borderWidth: 1,
  },

  roleTextWrap: {
    flex: 1,
  },

  roleTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0D1C11',
    marginBottom: 4,
  },

  roleSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '800',
    marginBottom: 5,
  },

  roleDescription: {
    fontSize: 12.5,
    color: '#606D5D',
    lineHeight: 18,
    marginBottom: 14,
  },

  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  primaryButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
  },

  primaryButtonIcon: {
    marginRight: 6,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 14,
  },

  secondaryButton: {
    flex: 1,
    minHeight: 46,
    backgroundColor: '#F2ECE0',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#F3E7CA',
  },

  secondaryButtonText: {
    color: '#606D5D',
    fontWeight: '800',
    fontSize: 14,
  },

  infoPanel: {
    backgroundColor: '#0D1C11',
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },

  infoTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 8,
  },

  infoText: {
    color: '#E3DECF',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 6,
  },

  resetButton: {
    backgroundColor: '#F8E1DD',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#F8E1DD',
  },

  resetButtonText: {
    color: '#C8331A',
    fontWeight: '900',
    fontSize: 14,
    marginLeft: 8,
  },

  buttonPressed: {
    opacity: 0.88,
  },
});
