import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Asset } from 'expo-asset';
import { Link, Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { isAdminHost } from '../services/adminHost';
import { useAuth } from '../context/AuthContext';
import roleWorkspace from '../services/roleWorkspace.cjs';
import { useCart } from '../context/CartContext';
import { getNearbyPlaces } from '../services/placeService';
import { uniqueDirectoryPlaces } from '../services/catalogIdentity';
import { NEARBY_RADIUS_OPTIONS, normalizeNearbyRadius, loadNearbyRadius, saveNearbyRadius } from '../services/nearbySearchSettings';
import nearbyDiscovery from '../services/nearbyDiscoveryController.cjs';
import PlaceCover from '../components/PlaceCover';
import ListingCommerceBand from '../components/ListingCommerceBand';
import useMarketplaceCommerce from '../hooks/use-marketplace-commerce';
import { canOrderAtRestaurant, getListingCommerce } from '../services/marketplaceCommerce';
import { getAllRestaurants } from '../services/restaurantService';
import { restaurantLogo } from '../services/merchantBrand';
import ownMedia from '../services/ownMedia.cjs';
import africanCatalogEligibility from '../services/africanCatalogEligibility.cjs';
import DishMarquee from '../components/DishMarquee';
import useHydratedWindowWidth from '../hooks/use-hydrated-window-width';
import Reveal from '../components/Reveal';
import JsonLd from '../components/JsonLd';
import { BrandFonts } from '../constants/brand';

// Web landing: inline vector icons are immediately visible, without waiting for a font fetch.
const WEB_ICON_PATHS = {
  'search-outline': 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm6-2 5 5',
  'arrow-forward': 'M4 12h15m-6-6 6 6-6 6',
  'bag-handle-outline': 'M5 8h14l2 13H3L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
  'close-circle': 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM8 8l8 8m0-8-8 8',
  'information-circle-outline': 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 9v6m0-10v.1',
  'locate-outline': 'M12 4v3m0 10v3M4 12h3m10 0h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  'navigate-outline': 'M3 11 21 3l-8 18-2-8-8-2Z',
  'person-circle-outline': 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM6 19c1-5 11-5 12 0',
  'person-outline': 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c0-6 16-6 16 0',
  'restaurant-outline': 'M5 3v7m4-7v7M3 7h8m-4 3v11M16 3v18m0-18c4 1 4 9 0 9',
  'shield-checkmark-outline': 'M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6l8-4Zm-4 10 3 3 5-6',
  'storefront-outline': 'M4 9l2-6h12l2 6M4 9v12h16V9M3 9h18m-11 12v-6h4v6',
  'basket-outline': 'M3 10h18l-2 11H5L3 10Zm5 0 4-7 4 7m-7 4v4m6-4v4',
  'map-outline': 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
  'remove': 'M4 12h16',
  'add': 'M4 12h16m-8-8v16',
};
function WebIcon({ name, size = 20, color = 'currentColor' }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}><path d={WEB_ICON_PATHS[name] || WEB_ICON_PATHS['information-circle-outline']} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

const HERO_IMAGE = require('../assets/images/osaveurs/mafe-poulet.jpg');

const EXPLORE_CATEGORIES = [
  {
    title: 'Restaurants africains',
    description: 'Plats maison, grillades, cuisine de rue et spécialités du continent.',
    action: 'Explorer les restaurants',
    filter: 'Africaine',
    image: require('../assets/images/osaveurs/tchep-poisson.jpg'),
    imageCredit: 'Illustration · O’Saveurs d’Afrique',
    icon: 'restaurant-outline',
  },
  {
    title: 'Épiceries africaines',
    description: 'Épices, farines, produits frais et ingrédients de nos cuisines.',
    action: 'Trouver une épicerie',
    filter: 'Épicerie',
    image: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=85',
    icon: 'basket-outline',
  },
  {
    title: 'Boutiques & salons afro',
    description: 'Mode, beauté, coiffure et commerces africains près de chez vous.',
    action: 'Voir les commerces',
    filter: 'Boutique',
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=85',
    icon: 'storefront-outline',
  },
];

// Motifs inspirés des textiles et décors de chaque région (tracés simples, sans fichier image : rien à télécharger).
const tile = (body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='56' height='56' viewBox='0 0 56 56'>${body}</svg>`)}")`;
const GOLD = "stroke='rgb(255,226,150)' fill='none' stroke-width='2'";
const PATTERNS = {
  // Ouest : bogolan (tissu de boue malien), croix et zigzags
  west: tile(`<g ${GOLD} opacity='.34'><path d='M0 28h56M28 0v56'/><path d='M0 8l7 7 7-7 7 7 7-7 7 7 7-7 7 7 7-7'/></g><rect x='24' y='24' width='8' height='8' fill='rgb(255,226,150)' opacity='.34'/>`),
  // Centre : étoffes kuba, losanges emboîtés
  central: tile(`<g ${GOLD} opacity='.34'><path d='M28 3l25 25-25 25L3 28z'/><path d='M28 17l11 11-11 11-11-11z'/></g>`),
  // Est : chevrons des tissus éthiopiens
  east: tile(`<g ${GOLD} opacity='.34'><path d='M0 14l28 14 28-14M0 38l28 14 28-14'/><path d='M0 -4l28 14 28-14'/></g>`),
  // Nord : étoile à huit branches des zelliges
  north: tile(`<g ${GOLD} opacity='.34'><rect x='14' y='14' width='28' height='28'/><rect x='14' y='14' width='28' height='28' transform='rotate(45 28 28)'/><circle cx='28' cy='28' r='5'/></g>`),
  // Australe : triangles à gradins des maisons ndebele
  south: tile(`<g fill='rgb(255,226,150)' opacity='.3'><path d='M0 56L28 4l28 52z'/></g><g fill='rgb(10,60,64)' opacity='.5'><path d='M14 56l14-26 14 26z'/></g>`),
};

const CUISINE_REGIONS = [
  { title: "Afrique de l'Ouest", countries: "Sénégal · Côte d'Ivoire · Nigeria · Ghana", dishes: ['Thieboudienne', 'Jollof', 'Mafé'], query: 'thieboudienne', from: '#0B4F2E', to: '#1F7A45', pattern: 'west' },
  { title: 'Afrique centrale', countries: 'Cameroun · RD Congo · Gabon · Congo', dishes: ['Ndolé', 'Pondu', 'Poulet DG'], query: 'ndolé', from: '#7A2E0E', to: '#B4491B', pattern: 'central' },
  { title: "Afrique de l'Est", countries: 'Éthiopie · Érythrée · Kenya · Tanzanie', dishes: ['Injera', 'Doro wat', 'Grillades'], query: 'injera', from: '#6B1D2A', to: '#9E2B3D', pattern: 'east' },
  { title: 'Afrique du Nord', countries: 'Maroc · Algérie · Tunisie · Égypte', dishes: ['Tajines', 'Couscous', 'Harira'], query: 'tajine', from: '#14306B', to: '#2447A0', pattern: 'north' },
  { title: 'Afrique australe', countries: 'Afrique du Sud · Mozambique · Zimbabwe · Namibie', dishes: ['Braai', 'Peri-peri', 'Bobotie'], query: 'peri-peri', from: '#0A5C63', to: '#0F7A80', pattern: 'south' },
];

const normalizeText = (value, fallback = '') => {
  const text = String(value ?? '').trim();
  return text || fallback;
};

const displayRole = (value) => normalizeText(value).toLowerCase();


const getCategoryLabel = (place) => {
  if (place?.category === 'african-grocery') return 'Épicerie africaine';
  if (place?.category === 'african-fast-food') return 'Fast-food africain';
  if (place?.category === 'african-salon') return 'Salon afro';
  if (place?.category === 'african-business') return 'Commerce africain';
  return 'Restaurant africain';
};

const isRealDirectoryPlace = (place) =>
  ['openstreetmap', 'public-directory'].includes(place?.source) || place?.isPublicListing === true;

// Discovery only: active registered restaurants with explicit African cuisine.
// No availability, delivery promise, or rating is inferred from the catalogue.
const isFeaturedAfricanRestaurant = (place) => {
  if (!place || place.isActive !== true || place.businessType !== 'restaurant' || isRealDirectoryPlace(place)) return false;
  return africanCatalogEligibility.isAfricanPlace(place);
};


export default function WebDiscoveryHome() {
  const { t } = useTranslation();
  const auth = useAuth() || {};
  const cart = useCart() || {};
  const width = useHydratedWindowWidth();
  const compact = width < 720;
  const compactNav = width < 1360;
  const compactActions = width < 1360;
  const tablet = width >= 720 && width < 1080;
  const [search, setSearch] = useState('');
  const [distance, setDistance] = useState(10);
  const [nearbyState, setNearbyState] = useState({ status: 'idle', places: [], radius: 10, partial: false });
  const nearby = nearbyState.places;
  const nearbyLoading = nearbyState.status === 'loading';
  const nearbySearched = nearbyState.status === 'ready';
  const radiusTouched = useRef(false);
  const radiusWrite = useRef(Promise.resolve());
  const nearbyController = useRef(null);
  const commerceStatus = useMarketplaceCommerce(!isAdminHost());
  const [featuredRestaurants, setFeaturedRestaurants] = useState([]);
  const [featuredStatus, setFeaturedStatus] = useState('loading');
  useEffect(() => {
    if (isAdminHost()) return undefined;
    let active = true;
    getAllRestaurants(null).then((items) => {
      if (!active) return;
      const valid = (Array.isArray(items) ? items : []).filter(isFeaturedAfricanRestaurant);
      valid.sort((a, b) => Number(Boolean(ownMedia.merchantCoverSource(b))) - Number(Boolean(ownMedia.merchantCoverSource(a))));
      setFeaturedRestaurants(valid);
      setFeaturedStatus('ready');
    }).catch(() => { if (active) setFeaturedStatus('error'); });
    return () => { active = false; };
  }, []);


  const cartCount = typeof cart.getTotalItems === 'function'
    ? Number(cart.getTotalItems()) || 0
    : 0;

  const displayedFeatured = useMemo(() => [...featuredRestaurants].sort((a,b) =>
    Number(canOrderAtRestaurant(commerceStatus,b)) - Number(canOrderAtRestaurant(commerceStatus,a))
  ).slice(0,6), [featuredRestaurants,commerceStatus]);
  const openExplorer = useCallback((category = '', query = '', partnersOnly = false) => {
    const params = {};
    if (category) params.category = category;
    if (query) params.q = query;
    if (partnersOnly) params.partners = '1';
    router.push(Object.keys(params).length
      ? { pathname: '/(tabs)/explore', params }
      : '/(tabs)/explore');
  }, []);

  // Le reste de l'accueil est rédigé en français : les nouveaux textes suivent, pour ne jamais mélanger deux langues
  // sur une même page (les traductions sont prêtes dans i18n/locales/*.json pour le jour où toute la page sera traduite).
  const tl = useCallback((key) => t(key, { lng: 'fr' }), [t]);
  const [openFaq, setOpenFaq] = useState(-1);
  const faqItems = useMemo(
    () => [4, 5].map((n) => ({ question: tl(`landing.faq${n}Q`), answer: tl(`landing.faq${n}A`) })),
    [tl]
  );
  const faqJsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    }),
    [faqItems]
  );

  // A controller belongs to this mounted view; never mutate a ref during render.
  useEffect(() => {
    const controller = nearbyDiscovery.createNearbyDiscoveryController({
      getPosition: () => new Promise((resolve, reject) => {
        const geolocation = globalThis?.navigator?.geolocation;
        if (!geolocation) { reject(new Error('POSITION_UNAVAILABLE')); return; }
        geolocation.getCurrentPosition(({ coords }) => resolve(coords), reject,
          { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
      }),
      loadPlaces: async (params) => {
        // Both directory routes are public: do not attach an account token.
        const result = await getNearbyPlaces(params);
        const places = [
          ...(Array.isArray(result?.restaurants) ? result.restaurants : []),
          ...(Array.isArray(result?.fastFoods) ? result.fastFoods : []),
          ...(Array.isArray(result?.groceries) ? result.groceries : []),
          ...(Array.isArray(result?.businesses) ? result.businesses : []),
        ].filter(isRealDirectoryPlace);
        return { places: uniqueDirectoryPlaces(places), partial: result?.directoryPartial === true };
      },
      onState: setNearbyState,
    });
    nearbyController.current = controller;
    let active = true;
    loadNearbyRadius().then(value => {
      if (active && !radiusTouched.current) setDistance(normalizeNearbyRadius(value));
    });
    return () => {
      active = false;
      controller.invalidate();
      if (nearbyController.current === controller) nearbyController.current = null;
    };
  }, []);
  const findNearby = useCallback(() => {
    radiusTouched.current = true;
    if (!nearbyController.current) return;
    return nearbyController.current.search(normalizeNearbyRadius(distance), { forcePosition: true });
  }, [distance]);
  const selectDistance = useCallback((value) => {
    const radius = normalizeNearbyRadius(value);
    radiusTouched.current = true;
    setDistance(radius);
    radiusWrite.current = radiusWrite.current.then(() => saveNearbyRadius(radius)).catch(() => {});
    if (!nearbyController.current) return;
    return nearbyController.current.selectRadius(radius);
  }, []);

  const openPlace = useCallback((place) => {
    router.push({
      pathname: '/place/[id]',
      params: {
        id: String(place?.id || place?.osmId || ''),
        source: normalizeText(place?.source, 'openstreetmap'),
        name: normalizeText(place?.name),
        category: normalizeText(place?.category),
        address: normalizeText(place?.address),
        cuisine: normalizeText(place?.cuisine),
        origin: normalizeText(place?.origin),
        city: normalizeText(place?.city),
        country: normalizeText(place?.country),
        distanceKm: place?.distanceKm == null ? '' : String(place.distanceKm),
        phone: normalizeText(place?.phone),
        email: normalizeText(place?.email),
        website: normalizeText(place?.website),
        menuUrl: normalizeText(place?.menuUrl),
        logoUrl: normalizeText(place?.logoUrl),
        imageUrl: normalizeText(place?.imageUrl),
        openingHours: normalizeText(place?.openingHours),
        description: normalizeText(place?.description),
        brand: normalizeText(place?.brand),
        operator: normalizeText(place?.operator),
        osmType: normalizeText(place?.osmType),
        osmId: normalizeText(place?.osmId),
        osmUrl: normalizeText(place?.osmUrl),
      },
    });
  }, []);

  // Adresse dédiée à l'administration : elle ouvre toujours l'espace admin.
  if (isAdminHost()) return <Redirect href="/admin" />;
  const workspace = roleWorkspace.workspaceRole(auth);
  if (!auth.loading && !roleWorkspace.isConsumer(workspace)) return <Redirect href={roleWorkspace.dashboardPath(workspace,auth.accountStatus||auth.user?.accountStatus)} />;
  const showPartnerAcquisition = roleWorkspace.canShowPartnerAcquisition(auth);

  const userName = normalizeText(auth.user?.firstName || auth.user?.name);
  const isAdminUser = ['admin', 'administrator', 'superadmin', 'super-admin', 'ops'].includes(
    displayRole(auth.role || auth.user?.role)
  );

  return (
    <View style={styles.page}>
      <JsonLd data={faqJsonLd} />
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.paper} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, compact && styles.scrollContentCompact]}>
        <View style={[styles.header, compact && styles.headerCompact]}>
          <Pressable style={[styles.brand, compact && styles.brandCompact]} onPress={() => router.replace('/')} accessibilityRole="button" accessibilityLabel="AFROEAT accueil">
            <Image source={require('../assets/images/icon.png')} style={styles.logo} contentFit="cover" />
            <View style={styles.brandCopy}>
              <Text style={styles.brandName}>AFROEAT</Text>
              <Text style={styles.brandTagline}>LES SAVEURS DE CHEZ NOUS</Text>
            </View>
          </Pressable>

          {!compactNav ? (
            <View style={styles.nav}>
              <Pressable accessibilityRole="link" onPress={() => openExplorer()}><Text style={styles.navText}>Explorer</Text></Pressable>
              <Pressable accessibilityRole="link" onPress={() => openExplorer('Africaine')}><Text style={styles.navText}>Restaurants</Text></Pressable>
              <Pressable accessibilityRole="link" onPress={() => openExplorer('Épicerie')}><Text style={styles.navText}>Épiceries</Text></Pressable>
              <Pressable accessibilityRole="link" onPress={() => openExplorer('Boutique')}><Text style={styles.navText}>Boutiques afro</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => scrollToSection('origines')}><Text style={styles.navText}>Nos cuisines</Text></Pressable>
            </View>
          ) : null}

          <View style={[styles.headerActions, compact && styles.headerActionsCompact]}>
            <Pressable style={styles.cartButton} onPress={() => router.push('/cart')} accessibilityRole="button" accessibilityLabel={t('nav.cart')}>
              <WebIcon name="bag-handle-outline" size={20} color={COLORS.ink} />
              {cartCount > 0 ? <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartCount > 99 ? '99+' : cartCount}</Text></View> : null}
            </Pressable>
            {auth.loading ? (
              <View style={[styles.accountPlaceholder, compactActions && styles.accountPlaceholderCompact]} />
            ) : auth.isAuthenticated ? (
              isAdminUser ? (
                <Pressable style={styles.accountButton} onPress={() => router.push('/admin')} accessibilityRole="link">
                  <WebIcon name="shield-checkmark-outline" size={18} color={COLORS.ink} />
                {!compactActions ? <Text style={styles.accountButtonText}>{t('nav.administration')}</Text> : null}
                </Pressable>
              ) : (
              <Pressable style={styles.accountButton} onPress={() => router.push('/(tabs)/profile')}>
                <WebIcon name="person-circle-outline" size={18} color={COLORS.ink} />
                {!compactActions ? <Text style={styles.accountButtonText}>{userName || 'Mon compte'}</Text> : null}
              </Pressable>
              )
            ) : (
              <>
                <Pressable
                  style={[styles.loginButton, compact && styles.loginButtonCompact]}
                  onPress={() => router.push('/auth/login?role=client')}
                  accessibilityRole="link"
                  accessibilityLabel={t('nav.signIn')}
                >
                  {compact ? <WebIcon name="person-outline" size={20} color={COLORS.ink} /> :
                    <Text style={styles.loginButtonText}>{t('nav.signIn')}</Text>}
                </Pressable>
                <Pressable accessibilityRole="link" style={[styles.signupButton, compactActions && styles.signupButtonCompact]} onPress={() => router.push('/auth/register-client')}><Text style={styles.signupButtonText}>S’inscrire</Text></Pressable>
              </>
            )}
          </View>
        </View>

        {compactNav ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.mobileNavScroll}
            contentContainerStyle={styles.mobileNav}
          >
            <Pressable accessibilityRole="link" onPress={() => openExplorer()}><Text style={styles.navText}>Explorer</Text></Pressable>
            <Pressable accessibilityRole="link" onPress={() => openExplorer('Africaine')}><Text style={styles.navText}>Restaurants</Text></Pressable>
            <Pressable accessibilityRole="link" onPress={() => openExplorer('Épicerie')}><Text style={styles.navText}>Épiceries</Text></Pressable>
            <Pressable accessibilityRole="link" onPress={() => openExplorer('Boutique')}><Text style={styles.navText}>Boutiques afro</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => scrollToSection('origines')}><Text style={styles.navText}>Nos cuisines</Text></Pressable>
          </ScrollView>
        ) : null}

        <View style={[styles.hero, compact && styles.heroCompact]}>
          <View style={[styles.heroCopy, compact && styles.heroCopyCompact]}>
            <Text style={styles.heroEyebrow}>DÉCOUVREZ LES SAVEURS AFRICAINES PRÈS DE CHEZ VOUS</Text>
            <Text role="heading" aria-level={1} style={[styles.heroTitle, compact && styles.heroTitleCompact]}>
              L’Afrique <Text style={styles.heroTitleAccent}>à votre table.</Text>
            </Text>
            <Text style={styles.heroDescription}>
              Découvrez les restaurants, épiceries et commerces africains près de chez vous.
            </Text>

            <View style={[styles.searchForm, compact && styles.searchFormCompact]}>
              <View style={[styles.searchInputWrap, compact && styles.searchInputWrapCompact]}>
                <WebIcon name="search-outline" size={20} color={COLORS.muted} />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  onSubmitEditing={() => openExplorer('', search.trim())}
                  placeholder="Un plat, un commerce ou une ville…"
                  placeholderTextColor={COLORS.muted}
                  style={styles.searchInput}
                  returnKeyType="search"
                  accessibilityLabel="Rechercher un plat, commerce ou ville"
                />
                {search ? <Pressable onPress={() => setSearch('')} accessibilityLabel="Effacer la recherche"><WebIcon name="close-circle" size={18} color={COLORS.muted} /></Pressable> : null}
              </View>
              <Pressable style={styles.searchButton} onPress={() => openExplorer('', search.trim())} accessibilityRole="button">
                <Text style={styles.searchButtonText}>Explorer</Text>
                <WebIcon name="arrow-forward" size={17} color={COLORS.ink} />
              </Pressable>
            </View>

            <View style={[styles.heroCtas, compact && styles.heroCtasCompact]}>
              <Pressable
                style={styles.heroOrderButton}
                onPress={() => openExplorer('Africaine')}
                accessibilityRole="button"
                accessibilityLabel="Voir les restaurants"
              >
                <WebIcon name="restaurant-outline" size={18} color={COLORS.ink} />
                <Text style={styles.heroOrderButtonText}>Voir les restaurants</Text>
                <WebIcon name="arrow-forward" size={16} color={COLORS.ink} />
              </Pressable>
              {showPartnerAcquisition ? (
              <Pressable
                style={styles.heroPartnerLink}
                onPress={() => router.push('/partner-apply')}
                accessibilityRole="link"
              >
                <Text style={styles.heroPartnerLinkText}>Devenir partenaire</Text>
              </Pressable>
              ) : null}
            </View>
            <Pressable style={styles.locationAction} onPress={() => findNearby()} accessibilityRole="button">
              <WebIcon name="navigate-outline" size={16} color="#EAB02F" />
              <Text style={styles.locationActionText}>Autour de moi</Text>
            </Pressable>
          </View>
          <View style={[styles.heroVisual, compact && styles.heroVisualCompact]}>
            <img src={Asset.fromModule(HERO_IMAGE).uri} alt="Illustration de mafé, O’Saveurs d’Afrique" fetchPriority="high" style={{ display: 'block', width: '100%', aspectRatio: 1.48, objectFit: 'cover' }} />
            <Text style={styles.heroCaption}>Illustration de mafé · O’Saveurs d’Afrique, Annemasse</Text>
          </View>
        </View>

        <View style={styles.marqueeWrap} aria-hidden>
          <DishMarquee />
        </View>

        <View style={[styles.content, compact && styles.contentCompact]}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionEyebrow}>NOS RESTAURANTS</Text>
            <Text role="heading" aria-level={2} style={styles.sectionTitle}>À découvrir sur AfroEat</Text>
            <Text style={styles.sectionSubtitle}>Découvrez les cartes et les adresses des restaurants africains répertoriés.</Text>
          </View>
          {displayedFeatured.length > 0 ? (
            <View style={[styles.nearbyGrid, compact && styles.nearbyGridCompact, { marginTop: 0 }]}>
              {displayedFeatured.map((place) => (
                <Pressable key={place._id || place.id} accessibilityRole="link" accessibilityLabel={`Découvrir ${place.name}, ${t(getListingCommerce(commerceStatus,place).actionKey)}`} onPress={() => router.push(`/restaurant/${place._id || place.id}`)} style={({ pressed }) => [styles.placeCard, { width: compact ? '100%' : tablet ? '48.5%' : '31.8%', minWidth: compact ? 0 : 235 }, pressed && styles.offerCardPressed]}>
                  <View style={styles.placeVisual}>
                    <PlaceCover place={{ ...place, logoUrl: restaurantLogo(place) }} source={ownMedia.merchantCoverSource(place)} style={styles.placeCover} markSize={92} badge />
                  </View>
                  <ListingCommerceBand status={commerceStatus} place={place} />
                  <View style={styles.placeBody}>
                    <Text style={styles.placeName} numberOfLines={1}>{place.name}</Text>
                    <Text style={styles.placeAddress} numberOfLines={1}>{place.address || place.city || 'Adresse répertoriée'}</Text>
                    <Text style={styles.placeDistance}>Découvrir la carte →</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.nearbyEmpty}>
              <Text style={styles.nearbyEmptyText}>{featuredStatus === 'loading' ? 'Chargement des restaurants…' : 'Explorez les restaurants africains de notre annuaire.'}</Text>
              <Pressable accessibilityRole="link" onPress={() => openExplorer('Africaine')} style={styles.nearbyEmptyAction}>
                <Text style={styles.nearbyEmptyActionText}>Explorer les restaurants →</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.sectionHeading}>
            <Text role="heading" aria-level={2} style={styles.sectionTitle}>Explorer par catégorie</Text>
          </View>

          <Reveal delay={80}><View style={[styles.offerGrid, compact && styles.offerGridCompact, tablet && styles.offerGridTablet]}>
            {EXPLORE_CATEGORIES.map((offer) => (
              <Pressable
                key={offer.title}
                style={({ pressed }) => [styles.offerCard, pressed && styles.offerCardPressed, { width: compact ? '100%' : tablet ? '48.5%' : '31.8%' }]}
                onPress={() => openExplorer(offer.filter)}
                accessibilityRole="button"
              >
                <View style={styles.offerImageWrap}>
                  <Image source={typeof offer.image === 'string' ? { uri: offer.image } : offer.image} style={styles.offerImage} contentFit="cover" transition={180} />
                  <Text style={styles.offerCredit}>{offer.imageCredit || 'Illustration'}</Text>
                  <View style={styles.offerImageShade} />
                  <View style={styles.offerIcon}><WebIcon name={offer.icon} size={20} color={COLORS.ink} /></View>
                </View>
                <View style={styles.offerBody}>
                  <Text style={styles.offerTitle}>{offer.title}</Text>
                  <Text style={styles.offerDescription}>{offer.description}</Text>
                  <View style={styles.offerLink}><Text style={styles.offerLinkText}>{offer.action}</Text><WebIcon name="arrow-forward" size={16} color={COLORS.gold} /></View>
                </View>
              </Pressable>
            ))}
          </View></Reveal>

          <View style={styles.nearbySection}>
            <View style={[styles.nearbyHeading, compact && styles.nearbyHeadingCompact]}>
              <View style={styles.nearbyHeadingCopy}>
                <Text style={styles.sectionEyebrow}>AUTOUR DE VOUS</Text>
                <Text style={styles.nearbyTitle}>Les adresses africaines à découvrir</Text>
                <Text style={styles.nearbySubtitle}>Les lieux affichés viennent de l’annuaire public selon votre position. Leur présence ici ne signifie pas qu’ils acceptent des commandes sur AFROEAT.</Text>
              </View>
              <Pressable style={styles.nearbyButton} onPress={() => findNearby()} disabled={nearbyLoading}>
                {nearbyLoading ? <ActivityIndicator size="small" color={COLORS.ink} /> : <WebIcon name="locate-outline" size={17} color={COLORS.ink} />}
                <Text style={styles.nearbyButtonText}>{nearbyLoading ? 'Recherche…' : 'Autour de moi'}</Text>
              </Pressable>
            </View>

            <View style={styles.distanceRow}>
              <Text style={styles.distanceLabel}>Rayon</Text>
              {NEARBY_RADIUS_OPTIONS.map((km) => (
                <Pressable key={km} style={[styles.distanceChip, distance === km && styles.distanceChipActive]} onPress={() => selectDistance(km)} accessibilityRole="button" accessibilityState={{ selected: distance === km }}>
                  <Text style={[styles.distanceChipText, distance === km && styles.distanceChipTextActive]}>{km} km</Text>
                </Pressable>
              ))}
            </View>

            {nearbyState.partial && (
              <Text accessibilityRole="alert" style={styles.nearbyStatusText}>Une partie de l’annuaire est momentanément indisponible. Les résultats affichés peuvent être incomplets.</Text>
            )}
            {nearbyLoading ? (
              <View style={styles.nearbyEmpty} accessibilityLiveRegion="polite">
                <ActivityIndicator size="small" color={COLORS.gold} />
                <Text style={styles.nearbyEmptyTitle}>Recherche des adresses dans un rayon de {distance} km…</Text>
              </View>
            ) : nearbyState.status === 'error' ? (
              <View style={[styles.nearbyEmpty, compact && styles.nearbyEmptyCompact]} accessibilityLiveRegion="polite">
                <View style={styles.nearbyEmptyCopy}>
                  <Text style={styles.nearbyEmptyTitle}>{nearbyState.reason === 'directory' ? 'Recherche momentanément indisponible' : 'Votre position n’a pas pu être récupérée'}</Text>
                  <Text style={styles.nearbyEmptyText}>{nearbyState.reason === 'permission' ? 'Autorisez la localisation dans votre navigateur ou explorez l’annuaire sans partager votre position.' : 'Réessayez ou explorez l’annuaire sans localisation.'}</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => findNearby()} style={styles.nearbyButton}><Text style={styles.nearbyButtonText}>Réessayer</Text></Pressable>
                <Pressable accessibilityRole="link" style={styles.nearbyEmptyAction} onPress={() => openExplorer()}><Text style={styles.nearbyEmptyActionText}>Explorer l’annuaire</Text></Pressable>
              </View>
            ) : nearby.length > 0 ? (
              <View style={[styles.nearbyGrid, compact && styles.nearbyGridCompact]}>
                {nearby.slice(0, 6).map((place) => (
                  <Pressable key={`${place.source}-${place.id || place.osmId}`} style={({ pressed }) => [styles.placeCard, { width: compact ? '100%' : tablet ? '48.5%' : '31.8%', minWidth: compact ? 0 : 235 }, pressed && styles.offerCardPressed]} onPress={() => openPlace(place)} accessibilityRole="button" accessibilityLabel={`${place.name}, ${t('listingCommerce.referenceAction')}`}>
                    <View style={styles.placeVisual}>
                      <PlaceCover place={place} style={styles.placeCover} markSize={92} badge />
                    </View>
                    <ListingCommerceBand status={commerceStatus} place={place} directory />
                    <View style={styles.placeBody}>
                      <Text style={styles.placeTypeInline}>{getCategoryLabel(place)}</Text>
                      <Text style={styles.placeName} numberOfLines={1}>{place.name}</Text>
                      <Text style={styles.placeAddress} numberOfLines={1}>{place.city || place.address || place.country || 'Adresse répertoriée'}</Text>
                      {place.distanceKm != null ? <Text style={styles.placeDistance}>{Number(place.distanceKm).toFixed(1)} km</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={[styles.nearbyEmpty, compact && styles.nearbyEmptyCompact]}>
                <View style={styles.nearbyEmptyIcon}><WebIcon name={nearbySearched ? 'search-outline' : 'map-outline'} size={23} color={COLORS.gold} /></View>
                <View style={styles.nearbyEmptyCopy}>
                  <Text style={styles.nearbyEmptyTitle}>{nearbyState.partial ? 'Résultats incomplets' : nearbySearched ? 'Aucune adresse trouvée dans ce rayon' : 'L’annuaire se révèle selon votre position'}</Text>
                  <Text style={styles.nearbyEmptyText}>{nearbyState.partial ? 'Réessayez pour obtenir les résultats complets.' : nearbySearched ? 'Essayez un rayon plus large ou relancez la recherche depuis Explorer.' : 'Autorisez la localisation pour voir les restaurants, épiceries et commerces africains réellement répertoriés autour de vous.'}</Text>
                </View>
                <Pressable style={styles.nearbyEmptyAction} onPress={() => openExplorer()}><Text style={styles.nearbyEmptyActionText}>Explorer l’annuaire</Text><WebIcon name="arrow-forward" size={15} color={COLORS.gold} /></Pressable>
              </View>
            )}
          </View>

          <Reveal><View style={styles.originsSection} nativeID="origines">
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionEyebrow}>VOYAGEZ PAR LES SAVEURS</Text>
              <Text role="heading" aria-level={2} style={styles.sectionTitle}>L’Afrique, <Text style={styles.sectionTitleAccent}>une région à la fois.</Text></Text>
              <Text style={styles.sectionSubtitle}>Parcourez les grandes traditions culinaires et retrouvez les adresses africaines qui les font vivre près de vous.</Text>
            </View>
            <View style={[styles.regionsGrid, compact && styles.regionsGridCompact, tablet && styles.regionsGridTablet]}>
              {CUISINE_REGIONS.map((region, index) => (
                <Pressable
                  key={region.title}
                  accessibilityRole="link"
                  accessibilityLabel={`${region.title} : ${region.dishes.join(', ')}`}
                  style={({ pressed, hovered }) => [
                    styles.regionCard,
                    { backgroundImage: `${PATTERNS[region.pattern]}, linear-gradient(135deg, ${region.from} 0%, ${region.to} 100%)`, backgroundColor: region.from },
                    hovered && styles.regionCardHover,
                    pressed && styles.offerCardPressed,
                    { width: compact ? '100%' : tablet ? (index < 4 ? '48.5%' : '100%') : (index < 3 ? '32.26%' : '49.2%') },
                  ]}
                  onPress={() => openExplorer('', region.query)}
                >
                  <Text style={styles.regionCountries}>{region.countries}</Text>
                  <Text role="heading" aria-level={3} style={styles.regionTitle}>{region.title}</Text>
                  <View style={styles.regionFooter}>
                    <View style={styles.regionDishes}>
                      {region.dishes.map((dish) => (
                        <View key={dish} style={styles.regionDish}><Text style={styles.regionDishText}>{dish}</Text></View>
                      ))}
                    </View>
                    <View style={styles.regionGo}>
                      <Text style={styles.regionGoText}>{tl('landing.regionCta')}</Text>
                      <View style={styles.regionArrow}><WebIcon name="arrow-forward" size={18} color={COLORS.ink} /></View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </View></Reveal>

          <Reveal>
            <View style={styles.sectionHeading}>
              <Text role="heading" aria-level={2} style={styles.sectionTitle}>Questions fréquentes</Text>
            </View>
            <View style={styles.faqList}>
              {faqItems.map((item, index) => {
                const open = openFaq === index;
                return (
                  <View key={item.question} style={styles.faqItem}>
                    <Pressable
                      onPress={() => setOpenFaq(open ? -1 : index)}
                      accessibilityRole="button"
                      aria-expanded={open}
                      style={styles.faqQuestion}
                    >
                      <Text role="heading" aria-level={3} style={styles.faqQuestionText}>{item.question}</Text>
                      <WebIcon name={open ? 'remove' : 'add'} size={22} color={COLORS.gold} />
                    </Pressable>
                    {open ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
                  </View>
                );
              })}
            </View>
          </Reveal>

          {showPartnerAcquisition ? (
          <Reveal><View style={[styles.partnerBanner, compact && styles.partnerBannerCompact]}>
            <View style={styles.partnerBannerIcon}><WebIcon name="storefront-outline" size={26} color={COLORS.gold} /></View>
            <View style={styles.partnerBannerCopy}>
              <Text style={styles.partnerBannerTitle}>Vous êtes commerçant ?</Text>
              <Text style={styles.partnerBannerText}>Proposez votre établissement sur AfroEat.</Text>
            </View>
            <Pressable style={styles.partnerBannerButton} onPress={() => router.push('/partner-apply')} accessibilityRole="link">
              <Text style={styles.partnerBannerButtonText}>Déposer ma candidature</Text>
              <WebIcon name="arrow-forward" size={17} color={COLORS.ink} />
            </Pressable>
          </View></Reveal>
          ) : null}
        </View>

        <View style={[styles.footer, compact && styles.footerCompact]}>
          <View style={styles.footerBrand}><Text style={styles.footerBrandName}>AFROEAT</Text></View>
          <View style={styles.footerLinks}>
            <Link href="/(tabs)/explore" style={styles.footerLink}>Restaurants</Link>
            <Link href={{ pathname: '/(tabs)/explore', params: { category: 'Épicerie' } }} style={styles.footerLink}>Épiceries</Link>
            <Link href={{ pathname: '/(tabs)/explore', params: { category: 'Boutique' } }} style={styles.footerLink}>Commerces africains</Link>
            {showPartnerAcquisition ? <Link href="/partner-apply" style={styles.footerLink}>Devenir partenaire</Link> : null}
            <Link href="/legal/privacy" style={styles.footerLink}>Confidentialité</Link>
            <Link href="/legal/terms" style={styles.footerLink}>Conditions</Link>
            <Link href="/legal/support" style={styles.footerLink}>Assistance</Link>
          </View>
          <Text style={styles.footerCopy}>© {new Date().getFullYear()} AFROEAT</Text>
        </View>
      </ScrollView>

    </View>
  );
}

const scrollToSection = (id) => {
  if (typeof document !== 'undefined') document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const COLORS = {
  paper: '#FCF9F1',
  cream: '#FCF9F1',
  ink: '#0D1C11',
  cocoa: '#142B24',
  gold: '#EAB02F',
  goldLight: '#EAB02F',
  goldText: '#805513',
  border: '#E3DECF',
  muted: '#606D5D',
  card: '#FFFDF9',
  surface: '#F2ECE0',
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COLORS.paper },
  accountPlaceholder: { width: 190, height: 42 },
  accountPlaceholderCompact: { width: 110, height: 42 },
  scrollContent: { width: '100%', alignItems: 'center' },
  scrollContentCompact: { paddingBottom: 84 },
  header: { width: '100%', maxWidth: 1440, minHeight: 82, paddingHorizontal: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.paper, zIndex: 5 },
  headerCompact: { minHeight: 68, paddingHorizontal: 16, paddingVertical: 8, flexWrap: 'wrap', rowGap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 185 },
  brandCompact: { minWidth: 0, maxWidth: '100%', gap: 7 },
  brandCopy: { minWidth: 0, flexShrink: 1 },
  logo: { width: 42, height: 42, borderRadius: 13 },
  brandName: { fontSize: 18, fontWeight: '900', letterSpacing: 2.5, color: COLORS.ink },
  brandTagline: { marginTop: 2, fontSize: 8, fontWeight: '700', letterSpacing: 1.25, color: COLORS.goldText },
  nav: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 27 },
  navText: { color: COLORS.ink, fontSize: 13, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerActionsCompact: { maxWidth: '100%', marginLeft: 'auto', flexWrap: 'wrap', gap: 6 },
  cartButton: { position: 'relative', width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  cartBadge: { position: 'absolute', top: -3, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gold },
  cartBadgeText: { color: COLORS.ink, fontSize: 9, fontWeight: '800' },
  loginButton: { height: 42, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
  loginButtonCompact: { width: 44, height: 44, paddingHorizontal: 0, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border },
  loginButtonText: { color: COLORS.ink, fontSize: 13, fontWeight: '700' },
  accountButton: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 9, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  accountButtonText: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  signupButton: { minHeight: 42, paddingHorizontal: 18, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gold },
  signupButtonCompact: { minHeight: 44, paddingHorizontal: 11, paddingVertical: 5 },
  signupButtonText: { color: COLORS.ink, fontSize: 14, fontWeight: '800' },
  mobileNavScroll: { width: '100%', flexGrow: 0, borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.paper },
  mobileNav: { minWidth: '100%', paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 26 },
  hero: { width: '100%', minHeight: 420, paddingVertical: 32, paddingHorizontal: 'max(36px, calc((100% - 1300px) / 2 + 36px))', flexDirection: 'row', alignItems: 'center', gap: 32, backgroundColor: COLORS.cocoa, overflow: 'hidden', position: 'relative' },
  heroCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, maxWidth: 700, zIndex: 2 },
  heroEyebrow: { color: COLORS.goldLight, letterSpacing: 1.3, fontSize: 10, fontWeight: '800', marginBottom: 12 },
  heroTitle: { maxWidth: 620, fontSize: 54, lineHeight: 60, color: COLORS.cream, fontFamily: BrandFonts.display, letterSpacing: -1.5 },
  heroVisual: { width: '44%', maxWidth: 600, alignSelf: 'center', backgroundColor: '#203C33', borderRadius: 24, overflow: 'hidden' },
  heroMainPhoto: { width: '100%', aspectRatio: 1.48 },
  heroCaption: { color: '#FCF9F1', fontSize: 12, paddingHorizontal: 14, paddingVertical: 9, lineHeight: 16 },
  heroTitleAccent: { color: COLORS.goldLight, fontStyle: 'italic' },
  heroDescription: { maxWidth: 570, marginTop: 10, color: '#F3E7CA', fontSize: 16, lineHeight: 25 },
  searchForm: { maxWidth: 750, marginTop: 18, padding: 7, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 10, backgroundColor: COLORS.card },
  searchInputWrap: { flex: 1, minWidth: 0, height: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13 },
  searchInput: { flex: 1, minWidth: 0, color: COLORS.ink, fontSize: 13, outlineStyle: 'none' },
  searchButton: { height: 50, paddingHorizontal: 19, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 7, backgroundColor: COLORS.goldLight },
  searchButtonText: { color: COLORS.ink, fontSize: 12, fontWeight: '800' },
  heroCtas: { marginTop: 16, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 },
  heroCtasCompact: { alignItems: 'stretch', flexDirection: 'column' },
  heroOrderButton: { minHeight: 47, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderRadius: 8, backgroundColor: COLORS.goldLight },
  heroOrderButtonText: { flexShrink: 1, color: COLORS.ink, fontSize: 12, fontWeight: '800' },
  heroPartnerLink: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 5 },
  heroPartnerLinkText: { color: COLORS.cream, fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
  locationAction: { alignSelf: 'flex-start', marginTop: 17, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 8 },
  locationActionText: { color: COLORS.cream, fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
  content: { width: '100%', maxWidth: 1300, paddingHorizontal: 36 },
  faqList: { marginTop: 22, maxWidth: 860, width: '100%', alignSelf: 'center' },
  faqItem: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  faqQuestion: { minHeight: 56, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  faqQuestionText: { flex: 1, color: COLORS.ink, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  faqAnswer: { paddingBottom: 18, paddingRight: 36, color: COLORS.muted, fontSize: 15, lineHeight: 24 },
  contentCompact: { paddingHorizontal: 20 },
  sectionHeading: { maxWidth: 740, marginTop: 36, marginBottom: 20 },
  sectionEyebrow: { color: COLORS.goldText, fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  sectionTitle: { marginTop: 9, color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 38, lineHeight: 45 },
  sectionTitleAccent: { color: COLORS.gold, fontStyle: 'italic' },
  sectionSubtitle: { marginTop: 9, maxWidth: 640, color: COLORS.muted, fontSize: 13, lineHeight: 21 },
  offerGrid: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  offerGridCompact: { flexDirection: 'column', gap: 15 },
  offerGridTablet: { justifyContent: 'space-between', gap: 14 },
  offerCard: { overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, backgroundColor: COLORS.card, marginBottom: 2 },
  offerCardPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  offerImageWrap: { height: 185, position: 'relative', backgroundColor: COLORS.surface },
  offerImage: { width: '100%', height: '100%' },
  offerCredit: {position:'absolute',right:8,top:8,backgroundColor:'rgba(20,43,36,0.86)',color:'#FCF9F1',paddingHorizontal:7,paddingVertical:4,borderRadius:5,fontSize:10,zIndex:2},
  offerImageShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 85, backgroundColor: 'rgba(8,68,36,0.24)' },
  offerIcon: { position: 'absolute', left: 15, bottom: 14, width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.goldLight },
  offerBody: { padding: 18 },
  offerTitle: { color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 20 },
  offerDescription: { minHeight: 44, marginTop: 8, color: COLORS.muted, fontSize: 12, lineHeight: 19 },
  offerLink: { marginTop: 17, flexDirection: 'row', alignItems: 'center', gap: 8 },
  offerLinkText: { color: COLORS.ink, fontSize: 11, fontWeight: '800' },
  nearbySection: { marginTop: 78, paddingVertical: 40, paddingHorizontal: 34, borderRadius: 16, backgroundColor: COLORS.surface },
  nearbyHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 25 },
  nearbyHeadingCompact: { flexDirection: 'column', alignItems: 'flex-start' },
  nearbyHeadingCopy: { flex: 1 },
  nearbyTitle: { marginTop: 8, color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 30, lineHeight: 37 },
  nearbySubtitle: { marginTop: 8, color: COLORS.muted, fontSize: 12, lineHeight: 20 },
  nearbyButton: { minHeight: 44, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 8, backgroundColor: COLORS.goldLight },
  nearbyButtonText: { color: COLORS.ink, fontSize: 11, fontWeight: '800' },
  distanceRow: { marginTop: 22, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  distanceLabel: { marginRight: 5, color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  distanceChip: { minWidth: 51, height: 31, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  distanceChipActive: { backgroundColor: COLORS.cocoa, borderColor: COLORS.cocoa },
  distanceChipText: { color: COLORS.ink, fontSize: 10, fontWeight: '700' },
  distanceChipTextActive: { color: COLORS.cream },
  nearbyGrid: { marginTop: 21, flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  nearbyGridCompact: { flexDirection: 'column' },
  placeCard: { width: '31.8%', minWidth: 235, overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  placeVisual: { width:'100%', aspectRatio:1.6, overflow:'hidden' },
  placeCover: { width:'100%',height:'100%' },
  placeTypeInline: { color: COLORS.goldText, fontSize: 9, fontWeight: '800', marginBottom: 4 },
  placeBody: { flex: 1, padding: 13 },
  placeName: { color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 16 },
  placeAddress: { marginTop: 5, color: COLORS.muted, fontSize: 10 },
  placeDistance: { marginTop: 8, color: COLORS.goldText, fontSize: 10, fontWeight: '800' },
  nearbyStatusText: { marginTop: 14, color: COLORS.ink, fontSize: 12, lineHeight: 18, fontWeight: '700' },
  nearbyEmpty: { marginTop: 22, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  nearbyEmptyCompact: { flexDirection: 'column', alignItems: 'flex-start' },
  nearbyEmptyIcon: { width: 43, height: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3E7CA' },
  nearbyEmptyCopy: { flex: 1 },
  nearbyEmptyTitle: { color: COLORS.ink, fontSize: 12, fontWeight: '800' },
  nearbyEmptyText: { marginTop: 4, color: COLORS.muted, fontSize: 11, lineHeight: 17 },
  nearbyEmptyAction: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nearbyEmptyActionText: { color: COLORS.ink, fontSize: 10, fontWeight: '800' },
  originsSection: { marginBottom: 72 },
  regionsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: '1.6%', rowGap: 16 },
  regionsGridCompact: { flexDirection: 'column' },
  regionsGridTablet: { justifyContent: 'space-between' },
  regionCard: {
    minHeight: 208,
    padding: 22,
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'space-between',
    backgroundSize: '56px 56px, 100% 100%',
    transitionProperty: 'transform, box-shadow',
    transitionDuration: '220ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
    boxShadow: '0 6px 16px rgba(8,68,36,0.14)',
  },
  regionCardHover: { transform: [{ translateY: -6 }], boxShadow: '0 18px 34px rgba(8,68,36,0.28)' },
  regionCountries: { color: 'rgba(255,255,255,0.86)', fontSize: 12, lineHeight: 18, fontWeight: '700', letterSpacing: 0.4 },
  regionTitle: { marginTop: 8, color: '#FFFFFF', fontFamily: BrandFonts.display, fontSize: 28, lineHeight: 34 },
  regionFooter: { marginTop: 18, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  regionDishes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flexShrink: 1 },
  regionDish: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.38)' },
  regionDishText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  regionGo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  regionGoText: { color: COLORS.gold, fontSize: 13, fontWeight: '800' },
  regionArrow: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gold },
  partnerBanner: { marginBottom: 72, padding: 30, flexDirection: 'row', alignItems: 'center', gap: 20, borderRadius: 13, backgroundColor: '#F3E7CA' },
  partnerBannerCompact: { flexDirection: 'column', alignItems: 'flex-start', padding: 21 },
  partnerBannerIcon: { width: 54, height: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cream },
  partnerBannerCopy: { flex: 1 },
  partnerBannerTitle: { marginTop: 7, color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 21 },
  partnerBannerText: { marginTop: 5, color: COLORS.muted, fontSize: 11, lineHeight: 17 },
  partnerBannerButton: { minHeight: 43, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 7, backgroundColor: COLORS.goldLight },
  partnerBannerButtonText: { color: COLORS.ink, fontSize: 10, fontWeight: '800' },
  footer: { width: '100%', paddingHorizontal: 42, paddingVertical: 38, backgroundColor: COLORS.cocoa },
  footerCompact: { paddingHorizontal: 20 },
  footerBrandName: { color: COLORS.cream, fontSize: 17, fontWeight: '900', letterSpacing: 3 },
  footerLinks: { marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', gap: 21 },
  footerLink: { color: '#F3E7CA', fontSize: 10 },
  footerCopy: { marginTop: 24, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#0D1C11', color: '#F3E7CA', fontSize: 11 },
  notice: { position: 'absolute', bottom: 24, left: 20, right: 20, maxWidth: 540, minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 8, backgroundColor: COLORS.cocoa, elevation: 8, zIndex: 20 },
  noticeText: { color: COLORS.cream, fontSize: 11, flex: 1, lineHeight: 16 },
  heroCompact: { minHeight: 0, paddingHorizontal: 18, paddingVertical: 24, flexDirection: 'column', alignItems: 'stretch', gap: 16 },
  heroCopyCompact: { width: '100%', flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  heroVisualCompact: { width: '100%', maxWidth: 480 },
  marqueeWrap: { backgroundColor: '#FBF6EC', paddingVertical: 10, width: '100%', maxWidth: '100%', overflow: 'hidden', alignSelf: 'stretch' },
  heroTitleCompact: { fontSize: 34, lineHeight: 39 },
  // Sur téléphone le formulaire est transparent : le champ garde son propre fond clair (texte lisible sur le vert).
  // Colonne : sans hauteur explicite le champ (flex: 1) s'effondre en fine pastille.
  searchInputWrapCompact: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', height: 50, backgroundColor: COLORS.card, borderRadius: 10 },
  searchFormCompact: { flexDirection: 'column', alignItems: 'stretch', backgroundColor: 'transparent', padding: 0 },
});
