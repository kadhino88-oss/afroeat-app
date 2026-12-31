import '../services/webAlert';
import '../services/webChunkRecovery';
import '../services/webErrorReporter';
import React, { useEffect } from 'react';
import { Stack, usePathname } from 'expo-router';
import { useFonts } from 'expo-font';
import { useTranslation } from 'react-i18next';
import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Platform, StyleSheet, StatusBar, View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import nativeSafeArea from '../services/nativeSafeArea.cjs';
import { isTestCommerceBuild } from '../services/marketplaceCommerce';
import AppStripeProvider from '../components/AppStripeProvider';
import WebNavBar from '../components/WebNavBar';
import WebScrollAssist from '../components/WebScrollAssist';
import { MAX_CONTENT_WIDTH } from '../hooks/use-grid-columns';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';
import { LanguageProvider } from '../context/LanguageContext';
import { setupPushNotifications } from '../services/notificationService';
import '../i18n';

/**
 * =========================================================
 * ROOT LAYOUT — AFROEAT
 * =========================================================
 *
 * RÈGLE CRITIQUE expo-router :
 * Le <Stack> doit TOUJOURS être rendu sans condition.
 * Le loading auth est géré dans app/index.js.
 */

function AppStack() {
  const { isAuthenticated, token, sessionError } = useAuth();
  const {t}=useTranslation();
  const pathname = usePathname() || '/';
  const RootContainer = Platform.OS === 'web' ? View : SafeAreaView;
  const nativeInsets = Platform.OS === 'web' ? {} : { edges: nativeSafeArea.rootSafeAreaEdges(pathname) };

  // Polices de marque : chargées sans bloquer le rendu (repli sur la police système).
  useFonts(Platform.OS === 'web' ? {
    ionicons: '/fonts/ionicons.ttf',
    Fraunces_600SemiBold: '/fonts/fraunces-600.ttf',
    Fraunces_700Bold: '/fonts/fraunces-700.ttf',
  } : { Fraunces_600SemiBold, Fraunces_700Bold });

  // Web : la page pré-rendue reste invisible jusqu'à ce que l'application soit prête (voir app/+html.js), pour qu'aucun
  // visiteur ne voie une mise en page calculée pour une autre largeur d'écran ; les moteurs de recherche lisent le HTML.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.classList.add('hydrated');
    }
  }, []);

  /**
   * =========================================================
   * NOTIFICATIONS PUSH
   * =========================================================
   * Dès qu'un utilisateur est authentifié (login OU session
   * restaurée au démarrage), on demande la permission
   * notifications et on synchronise le token Expo avec le
   * backend. Ne bloque jamais l'app en cas d'échec/refus.
   */
  useEffect(() => {
    if (!isAuthenticated || !token) {
      return;
    }

    let isMounted = true;

    setupPushNotifications(token).catch((error) => {
      if (isMounted) {
        console.log('Erreur setupPushNotifications :', error);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, token]);

  return (
    <RootContainer style={styles.webRoot} {...nativeInsets}>
      <StatusBar barStyle="dark-content" backgroundColor="#FBF6EC" />
      {isTestCommerceBuild() && (
        <View style={styles.testBanner} accessibilityRole="alert">
          <Text style={styles.testBannerText}>MODE TEST · Aucun paiement réel / No real payment</Text>
        </View>
      )}

      {sessionError==='AUTH_INVALID_SERVER_ROLE' && <View style={styles.sessionWarning} accessibilityRole="alert"><Text style={styles.sessionWarningText}>{t('auth.invalidServerRole')}</Text></View>}
      {/* Site web : barre de navigation (accueil, explorer, commandes, profil, panier, retour). */}
      <WebNavBar placement="top" />
      <WebScrollAssist />

      {/* La page d'accueil occupe toute la largeur ; les autres pages sont centrées. */}
      <View style={[styles.webContent, pathname === '/' && styles.webContentFull]}>
      <Stack
        initialRouteName="index"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: styles.scene,
        }}
      >
        {/* ================================================= */}
        {/* ENTRY */}
        {/* ================================================= */}
        <Stack.Screen name="index" />

        {/* ================================================= */}
        {/* AUTH */}
        {/* ================================================= */}
        <Stack.Screen name="auth" />

        {/* ================================================= */}
        {/* NOTIFICATIONS */}
        {/* ================================================= */}
        <Stack.Screen name="notifications" />

        {/* ================================================= */}
        {/* CLIENT TABS */}
        {/* ================================================= */}
        <Stack.Screen name="(tabs)" />

        {/* ================================================= */}
        {/* CLIENT SCREENS */}
        {/* ================================================= */}
        <Stack.Screen name="cart" />
        <Stack.Screen name="checkout" />
        <Stack.Screen name="favorites" />
        <Stack.Screen name="map" />
        <Stack.Screen
          name="modal"
          options={{
            presentation: 'modal',
            animation: 'fade_from_bottom',
          }}
        />
        <Stack.Screen name="order/[id]" />
        <Stack.Screen name="profile" />

        {/* ================================================= */}
        {/* RESTAURANT */}
        {/* ================================================= */}
        <Stack.Screen name="restaurant" />
        <Stack.Screen name="place/[id]" />
        <Stack.Screen name="partner-apply" />
        <Stack.Screen name="courier-apply" />

        {/* ================================================= */}
        {/* LIVRAISON */}
        {/* ================================================= */}
        <Stack.Screen name="livraison" />

        {/* ================================================= */}
        {/* ADMIN */}
        {/* ================================================= */}
        <Stack.Screen name="admin" />
      </Stack>
      </View>
      <WebNavBar placement="bottom" />
    </RootContainer>
  );
}

export default function RootLayout() {
  return (
    <LanguageProvider>
      <AppStripeProvider>
        <AuthProvider>
          <CartProvider>
            <AppStack />
          </CartProvider>
        </AuthProvider>
      </AppStripeProvider>
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
  sessionWarning:{width:'100%',padding:12,backgroundColor:'#FDEBD7',alignItems:'center'},
  sessionWarningText:{fontSize:14,color:'#70240C',textAlign:'center',fontWeight:'700'},
  testBanner: { width: '100%', backgroundColor: '#F5D78A', paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  testBannerText: { color: '#412B0A', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  // Racine : sur le web, fond crème pleine largeur ; contenu centré (1200 px max).
  webRoot: {
    flex: 1,
    backgroundColor: '#FBF6EC',
  },
  webContent: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? MAX_CONTENT_WIDTH : undefined,
    minHeight: 0,
    alignSelf: 'center',
  },
  // « undefined » est ignoré par le moteur de style web (la limite de 1200 px restait active) : valeur explicite.
  webContentFull: { maxWidth: '100%' },
  scene: {
    flex: 1,
    backgroundColor: '#FBF6EC',
  },
});
