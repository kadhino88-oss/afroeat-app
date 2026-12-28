import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  ScrollView,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  StatusBar,
  Switch,
  Alert,
} from 'react-native';
import { router, useFocusEffect, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import FadeInView from '../../components/FadeInView';
import AccountPrivacyLink from '../../components/AccountPrivacyLink';
import { useAuth } from '../../context/AuthContext';
import {
  getAssignedOrders,
  getMyDeliveryProfile,
  getMyDeliveryEarnings,
  setMyAvailability,
} from '../../services/deliveryService';

/**
 * HELPERS
 */

const normalizeRole = (v) => String(v || '').trim().toLowerCase();
const isDriver = (r) =>
  r === 'livreur' || r === 'driver' || r === 'delivery';

const normalizeNumber = (v, f = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : f;
};

const normalizeArray = (v) => (Array.isArray(v) ? v : []);

const formatPrice = (v, currency = 'EUR') => {
  const code = String(currency || 'EUR').toUpperCase();
  try {
    return new Intl.NumberFormat('fr-CH', { style: 'currency', currency: code }).format(normalizeNumber(v));
  } catch {
    return `${normalizeNumber(v).toFixed(2)} ${code}`;
  }
};

/**
 * SCREEN
 */

export default function LivraisonProfileScreen() {
  const { t } = useTranslation();
  const auth = useAuth() || {};

  const user = auth.user ?? null;
  const role = auth.role;
  const token = auth.token;
  const isAuthenticated = Boolean(auth.isAuthenticated);
  const authLoading = Boolean(auth.loading);

  const currentRole = useMemo(
    () => normalizeRole(role || user?.role),
    [role, user]
  );

  const [orders, setOrders] = useState([]);
  const [earnings, setEarnings] = useState({ total: 0, currency: 'EUR' });
  const [loading, setLoading] = useState(true);
  // État réel enregistré sur le serveur (et non un simple interrupteur local).
  const [online, setOnline] = useState(false);
  const [savingOnline, setSavingOnline] = useState(false);
  // null = inconnu (profil pas encore chargé) ; false = vérification par AFROEAT en attente.
  const [verified, setVerified] = useState(null);

  /**
   * FETCH GLOBAL DRIVER DATA
   */

  const fetchData = useCallback(async () => {
    if (!token || !isDriver(currentRole)) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      const [data, profile, myEarnings] = await Promise.all([
        getAssignedOrders(token),
        getMyDeliveryProfile(token).catch(() => null),
        getMyDeliveryEarnings(token).catch(() => null),
      ]);

      setOrders(normalizeArray(data));
      if (myEarnings) setEarnings(myEarnings);
      if (profile) {
        setOnline(Boolean(profile.isAvailable));
        setVerified(Boolean(profile.isIdentityVerified) && profile.isWorkAuthorized !== false);
      }
    } catch (e) {
      console.log(e);
      Alert.alert(t('common.error'), t('livraison.profile.errorLoadBody'));
    } finally {
      setLoading(false);
    }
  }, [token, currentRole, t]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  /**
   * STATS
   */

  const stats = useMemo(() => {
    const delivered = orders.filter((o) => o?.status === 'Livrée');

    const active = orders.filter(
      (o) => o?.status !== 'Livrée'
    ).length;

    return {
      total: delivered.length,
      active,
    };
  }, [orders]);

  /**
   * ACTIONS
   */

  const toggleOnline = async () => {
    if (savingOnline) return;
    const next = !online;
    try {
      setSavingOnline(true);
      const saved = await setMyAvailability(next, token);
      setOnline(saved);
      Alert.alert(
        t('livraison.profile.statusTitle'),
        saved ? t('livraison.profile.onlineNowMessage') : t('livraison.profile.offlineNowMessage')
      );
    } catch (error) {
      // Ex. : identité pas encore vérifiée par l'équipe AFROEAT.
      Alert.alert(t('common.error'), error?.message || t('livraison.profile.errorLoadBody'));
    } finally {
      setSavingOnline(false);
    }
  };

  /**
   * GUARDS
   */

  if (authLoading || loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#C8331A" />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/auth/login?role=livreur" />;
  }

  if (!isDriver(currentRole)) {
    return <Redirect href="/(tabs)/index" />;
  }

  /**
   * RENDER
   */

  return (
    <FadeInView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* HEADER */}
        <View style={styles.header}>
          <Text style={styles.name}>
            {user?.name || t('livraison.profile.defaultName')}
          </Text>
          <Text style={styles.sub}>
            {user?.email || ''}
          </Text>
        </View>

        <Pressable accessibilityRole="button" onPress={()=>router.push('/account/info')} style={[styles.card,styles.personLink]}>
          <Ionicons name="person-circle-outline" size={22} color="#084424" />
          <Text style={styles.personLinkText}>{t('profile.info.pageTitle')}</Text>
          <Ionicons name="chevron-forward" size={18} color="#084424" />
        </Pressable>
        {/* ONLINE SWITCH */}
        <View style={styles.card}>
          <Text style={styles.label}>{t('livraison.profile.availabilityLabel')}</Text>

          <View style={styles.row}>
            <Text style={styles.status}>
              {online ? t('livraison.profile.onlineStatus') : t('livraison.profile.offlineStatus')}
            </Text>

            <Switch
              value={online}
              onValueChange={toggleOnline}
              disabled={savingOnline || verified === false}
            />
          </View>

          {verified === false ? (
            <View style={styles.verifyBox}>
              <Text style={styles.verifyTitle}>{t('livraison.profile.verificationTitle')}</Text>
              <Text style={styles.verifyText}>{t('livraison.profile.verificationBody')}</Text>
              <Text style={styles.verifyText}>{t('livraison.profile.verificationNext')}</Text>
              <Pressable accessibilityRole="button" onPress={() => router.push('/account/verification')} style={styles.verifyButton}>
                <Text style={styles.verifyButtonText}>{t('verification.cta')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        {/* STATS */}
        <View style={styles.card}>
          <Text style={styles.label}>{t('livraison.profile.performanceLabel')}</Text>

          <Text>{t('livraison.profile.deliveriesCountLabel', { count: stats.total })}</Text>
          <Text>{t('livraison.profile.activeCountLabel', { count: stats.active })}</Text>
          <Text>{t('livraison.profile.revenueLabel', { amount: formatPrice(earnings.total, earnings.currency) })}</Text>
        </View>

        {/* NAV */}
        <View style={styles.card}>
          <Pressable
            style={styles.nav}
            onPress={() => router.push('/livraison/orders')}
          >
            <Ionicons name="list-outline" size={20} />
            <Text style={styles.navText}>{t('livraison.profile.myDeliveriesNav')}</Text>
          </Pressable>

          <Pressable
            style={styles.nav}
            onPress={() => router.push('/livraison/history')}
          >
            <Ionicons name="time-outline" size={20} />
            <Text style={styles.navText}>{t('livraison.profile.historyNav')}</Text>
          </Pressable>
          <Pressable
            style={styles.nav}
            onPress={() => router.push('/account/payouts')}
          >
            <Ionicons name="wallet-outline" size={20} />
            <Text style={styles.navText}>{t('payouts.profileLink')}</Text>
          </Pressable>
        </View>
        <AccountPrivacyLink />
      </ScrollView>
    </FadeInView>
  );
}

/**
 * STYLES
 */

const styles = StyleSheet.create({
  personLink:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10},
  personLinkText:{flex:1,color:'#084424',fontWeight:'800',fontSize:15},
  container: { flex: 1, backgroundColor: '#FBF6EC' },

  content: {
    padding: 20,
  },

  loader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  header: {
    marginBottom: 20,
  },

  name: {
    fontSize: 22,
    fontWeight: '900',
  },

  sub: {
    color: '#777',
  },

  card: {
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 14,
    marginBottom: 14,
  },

  label: {
    fontWeight: '800',
    marginBottom: 10,
  },

  verifyBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#FBF1D9',
    borderWidth: 1,
    borderColor: '#EAB02F',
  },
  verifyButton: { marginTop: 12, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#084424' },
  verifyButtonText: { color: '#FBF6EC', fontWeight: '800' },
  verifyTitle: { color: '#301904', fontWeight: '800', fontSize: 15 },
  verifyText: { marginTop: 6, color: '#4A3A1A', fontSize: 14, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  status: {
    fontWeight: '700',
  },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },

  navText: {
    marginLeft: 10,
    fontWeight: '700',
  },
});
