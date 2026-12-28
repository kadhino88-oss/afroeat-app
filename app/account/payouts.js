import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { isAllowedPaymentUrl } from '../../services/inputGuards';
import payoutNavigation from '../../services/payoutNavigation.cjs';
import * as WebBrowser from 'expo-web-browser';

import { useAuth } from '../../context/AuthContext';
import {
  createStripeConnectDashboardLink,
  createStripeConnectOnboardingLink,
  getStripeConnectStatus,
} from '../../services/stripeConnectService';

/** Pays proposés au pilote, sous réserve des contrôles Stripe et de la plateforme. */
const PAYOUT_COUNTRIES = [
  { code: 'CH', labelKey: 'payouts.countrySwitzerland' },
  { code: 'FR', labelKey: 'payouts.countryFrance' },
];

export default function PayoutsScreen() {
  const { t } = useTranslation();
  const auth = useAuth();
  const [countryCode, setCountryCode] = useState(
    String(auth.user?.countryCode || '').toUpperCase()
  );
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [actionError, setActionError] = useState(false);
  const requestGeneration = useRef(0);
  const actionInProgress = useRef(false);
  const eligibleRole = ['restaurant', 'livreur'].includes(String(auth.role || auth.user?.role || '').toLowerCase());

  const loadStatus = useCallback(async () => {
    if (!auth.token || !eligibleRole) return;
    const generation = ++requestGeneration.current;
    setLoading(true);
    setStatusError(false);
    try {
      const result = await getStripeConnectStatus(auth.token);
      if (generation !== requestGeneration.current) return;
      if (result?.success !== true || typeof result.hasAccount !== 'boolean') throw new Error('Invalid payout status');
      setStatus(result);
      if (result?.countryCode) setCountryCode(String(result.countryCode).toUpperCase());
    } catch {
      if (generation === requestGeneration.current) {
        setStatus(null);
        setStatusError(true);
      }
    } finally {
      if (generation === requestGeneration.current) setLoading(false);
    }
  }, [auth.token, eligibleRole]);

  useFocusEffect(
    useCallback(() => {
      loadStatus();
      return () => { requestGeneration.current += 1; };
    }, [loadStatus])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') loadStatus();
    });
    return () => subscription.remove();
  }, [loadStatus]);

  if (auth.loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#084424" /></View>;
  }
  if (!auth.isAuthenticated || !auth.token) return <Redirect href="/auth/role" />;
  if (!eligibleRole) {
    return <Redirect href="/(tabs)" />;
  }

  const openSecureLink = async (url) => {
    if (!payoutNavigation.isConnectUrl(url)) throw new Error(t('payouts.statusError'));
    return payoutNavigation.openConnectUrl(url, {
      web: Platform.OS === 'web',
      navigate: target => globalThis.location.assign(target),
      openBrowser: target => WebBrowser.openBrowserAsync(target),
    });
  };
  const startOnboarding = async () => {
    if (actionInProgress.current || loading || statusError || !status) return;
    const normalizedCountry = countryCode.trim().toUpperCase();
    if (!PAYOUT_COUNTRIES.some(country => country.code === normalizedCountry)) {
      Alert.alert(t('common.error'), t('payouts.countryCodeError'));
      return;
    }
    try {
      actionInProgress.current = true;
      setOpening(true);
      setActionError(false);
      const result = await createStripeConnectOnboardingLink(normalizedCountry, auth.token);
      if (!result?.url || !isAllowedPaymentUrl(result.url)) throw new Error(t('payouts.statusError'));
      await openSecureLink(result.url);
      if (Platform.OS !== 'web') await loadStatus();
    } catch {
      setActionError(true);
    } finally {
      actionInProgress.current = false;
      setOpening(false);
    }
  };

  const openStripeDashboard = async () => {
    if (actionInProgress.current || loading || statusError || !status?.accountReady) return;
    try {
      actionInProgress.current = true;
      setOpening(true);
      setActionError(false);
      const result = await createStripeConnectDashboardLink(auth.token);
      if (!result?.url || !isAllowedPaymentUrl(result.url)) throw new Error(t('payouts.statusError'));
      await openSecureLink(result.url);
      if (Platform.OS !== 'web') await loadStatus();
    } catch {
      setActionError(true);
    } finally {
      actionInProgress.current = false;
      setOpening(false);
    }
  };

  // « Prêt » = le partenaire a terminé son dossier Stripe, même si la plateforme n'a pas encore ouvert les
  // versements (sinon l'écran affichait « vérification en cours » pour toujours).
  const isReady = status?.connected === true || status?.accountReady === true;
  const statusLabel = statusError ? t('payouts.statusError') : status?.connected
    ? t('payouts.statusConnected')
    : status?.accountReady
      ? t('payouts.statusPlatformPaused')
      : status?.detailsSubmitted
      ? t('payouts.statusReview')
      : t('payouts.statusIncomplete');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
        <Ionicons name="arrow-back" size={21} color="#0D1C11" />
      </Pressable>

      <Text style={styles.eyebrow}>AFROEAT</Text>
      <Text style={styles.title}>{t('payouts.title')}</Text>
      <Text style={styles.body}>{t('payouts.intro')}</Text>
      <Text style={styles.bodySmall}>{t('payouts.noSeparateAccount')}</Text>
      <Text style={styles.bodySmall}>{t('payouts.identityHelp')}</Text>

      <View style={styles.statusCard}>
        {loading ? (
          <ActivityIndicator color="#084424" />
        ) : (
          <>
            <View style={styles.statusRow}>
              <Ionicons
                name={isReady ? 'checkmark-circle' : 'time-outline'}
                size={23}
                color={isReady ? '#084424' : '#C8331A'}
              />
              <Text style={styles.statusText}>{statusLabel}</Text>
            </View>
            {Number(status?.requirementsDueCount) > 0 && (
              <Text style={styles.bodySmall}>
                {t('payouts.requirementsDue', { count: status.requirementsDueCount })}
              </Text>
            )}
          </>
        )}
      </View>

      {!statusError && !isReady && status && (
        <View style={styles.formCard}>
          <Text style={styles.label}>{t('payouts.countryLabel')}</Text>
          <View style={styles.countryRow}>
            {PAYOUT_COUNTRIES.map((country) => {
              const selected = countryCode === country.code;
              return (
                <Pressable
                  key={country.code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected, disabled: opening || loading || status?.hasAccount === true }}
                  accessibilityLabel={t(country.labelKey)}
                  disabled={opening || loading || status?.hasAccount === true}
                  onPress={() => setCountryCode(country.code)}
                  style={[styles.countryChip, selected && styles.countryChipSelected]}
                >
                  <Text style={[styles.countryChipText, selected && styles.countryChipTextSelected]}>
                    {t(country.labelKey)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.bodySmall}>{t(status?.hasAccount ? 'payouts.countryLocked' : 'payouts.countryHelp')}</Text>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={loading || opening || Boolean(isReady) || statusError || !status || !PAYOUT_COUNTRIES.some(country => country.code === countryCode)}
        onPress={startOnboarding}
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (loading || opening || isReady || statusError || !status || !PAYOUT_COUNTRIES.some(country => country.code === countryCode)) && styles.disabled]}
      >
        {opening ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="wallet-outline" size={19} color="#FFFFFF" />}
        <Text style={styles.primaryButtonText}>
          {status?.detailsSubmitted ? t('payouts.continueButton') : t('payouts.connectButton')}
        </Text>
      </Pressable>

      {isReady && (
        <Pressable accessibilityRole="link" disabled={loading || opening || statusError} onPress={openStripeDashboard} style={styles.refreshButton}>
          <Ionicons name="open-outline" size={18} color="#084424" />
          <Text style={styles.refreshText}>{t('payouts.manageButton')}</Text>
        </Pressable>
      )}

      {actionError && <Text accessibilityRole="alert" style={styles.bodySmall}>{t('payouts.actionError')}</Text>}
      <Pressable accessibilityRole="button" disabled={loading || opening} onPress={loadStatus} style={styles.refreshButton}>
        <Ionicons name="refresh-outline" size={18} color="#084424" />
        <Text style={styles.refreshText}>{t('payouts.refreshButton')}</Text>
      </Pressable>

      <View style={styles.notice}>
        <Ionicons name="lock-closed-outline" size={19} color="#301904" />
        <Text style={styles.noticeText}>{t('payouts.secureNotice')}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FBF6EC' },
  content: { padding: 22, paddingBottom: 48 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FBF6EC' },
  backButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center', marginBottom: 22 },
  eyebrow: { color: '#084424', fontWeight: '900', letterSpacing: 1.2, marginBottom: 8 },
  title: { fontSize: 28, lineHeight: 34, color: '#0D1C11', fontWeight: '900', marginBottom: 10 },
  body: { color: '#606D5D', fontSize: 15, lineHeight: 22, marginBottom: 18 },
  bodySmall: { color: '#606D5D', fontSize: 13, lineHeight: 19, marginTop: 8 },
  statusCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, marginBottom: 14, minHeight: 68, justifyContent: 'center' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusText: { color: '#0D1C11', fontSize: 16, fontWeight: '800' },
  formCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, marginBottom: 16 },
  label: { color: '#0D1C11', fontWeight: '800', marginBottom: 8 },
  countryRow: { flexDirection: 'row', gap: 10 },
  countryChip: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 11, borderWidth: 1, borderColor: '#E3DECF', backgroundColor: '#FFFDF9' },
  countryChipSelected: { borderColor: '#084424', backgroundColor: '#084424' },
  countryChipText: { color: '#0D1C11', fontWeight: '700', fontSize: 15 },
  countryChipTextSelected: { color: '#FBF6EC' },
  input: { borderWidth: 1, borderColor: '#E3DECF', borderRadius: 11, minHeight: 50, paddingHorizontal: 14, fontSize: 16, color: '#0D1C11' },
  primaryButton: { minHeight: 54, borderRadius: 13, backgroundColor: '#084424', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.82 },
  refreshButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  refreshText: { color: '#084424', fontWeight: '800' },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#F3E7CA', borderRadius: 12, padding: 14, marginTop: 8 },
  noticeText: { flex: 1, color: '#301904', fontSize: 13, lineHeight: 19 },
});
