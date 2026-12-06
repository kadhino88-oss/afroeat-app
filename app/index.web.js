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
import { Ionicons } from '@expo/vector-icons';
import { Link, Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { isAdminHost } from '../services/adminHost';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { getNearbyPlaces } from '../services/placeService';
import { DEFAULT_NEARBY_RADIUS, loadNearbyRadius, NEARBY_RADIUS_OPTIONS, saveNearbyRadius } from '../services/nearbySearchSettings';
import { getNearbyRestaurants } from '../services/restaurantService';
import { mergeNearbyCatalogue } from '../services/nearbyCatalogue';
import { PlaceLogo } from '../components/PlaceCover';
import DishMarquee from '../components/DishMarquee';
import useHydratedWindowWidth from '../hooks/use-hydrated-window-width';
import HeroVideo from '../components/HeroVideo';
import Reveal from '../components/Reveal';
import JsonLd from '../components/JsonLd';
import { BrandFonts } from '../constants/brand';

const HERO_IMAGE = 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1400&q=90';

const EXPLORE_CATEGORIES = [
  {
    title: 'Restaurants africains',
    description: 'Plats maison, grillades, cuisine de rue et spécialités du continent.',
    action: 'Explorer les restaurants',
    filter: 'Africaine',
    image: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85',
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
  const [distance, setDistance] = useState(DEFAULT_NEARBY_RADIUS);
  const distanceTouched = useRef(false);
  const [position, setPosition] = useState(null);
  const [locating, setLocating] = useState(false);
  const [nearbyResult, setNearbyResult] = useState(null);
  const current = nearbyResult?.position === position && nearbyResult?.radius === distance ? nearbyResult : null;
  const nearby = useMemo(() => current ? mergeNearbyCatalogue(current.partners, current.places) : [], [current]);
  const nearbyLoading = locating || Boolean(position && (!current || current.pending > 0));
  const nearbySearched = Boolean(current && current.pending === 0);
  const [notice, setNotice] = useState('');


  const cartCount = typeof cart.getTotalItems === 'function'
    ? Number(cart.getTotalItems()) || 0
    : 0;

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
  const [openFaq, setOpenFaq] = useState(0);
  const faqItems = useMemo(
    () => [1, 2, 3, 4, 5].map((n) => ({ question: tl(`landing.faq${n}Q`), answer: tl(`landing.faq${n}A`) })),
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

  const showNotice = useCallback((message) => {
    setNotice(message);
    setTimeout(() => setNotice(''), 3600);
  }, []);

  useEffect(() => {
    let active = true;
    loadNearbyRadius().then((km) => {
      if (active && !distanceTouched.current) setDistance(km);
    });
    return () => { active = false; };
  }, []);

  const changeDistance = (km) => {
    distanceTouched.current = true;
    setDistance(km);
    void saveNearbyRadius(km);
  };

  useEffect(() => {
    if (!position) return undefined;
    let active = true;
    const result = { position, radius: distance, partners: [], places: [], pending: 2, incomplete: false };
    const params = { ...position, token: auth.token || null };
    // Chaque source devient visible dès sa réponse. Une ancienne recherche ne peut pas remplacer la nouvelle.
    const publish = async (key, request) => {
      try {
        result[key] = await request;
      } catch {
        result.incomplete = true;
      } finally {
        result.pending -= 1;
        if (active) setNearbyResult({ ...result });
      }
    };
    void publish('partners', getNearbyRestaurants({ ...params, maxDistance: distance }).then((partners) =>
      partners.filter((p) => p._id).map((p) => ({ ...p, source: 'afroeat-partner' }))
    ));
    void publish('places', getNearbyPlaces({ ...params, radius: distance }).then((directory) => {
      if (directory.partial) result.incomplete = true;
      return [...directory.restaurants, ...directory.fastFoods, ...directory.groceries, ...directory.businesses]
        .filter(isRealDirectoryPlace).sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    }));
    return () => { active = false; };
  }, [auth.token, distance, position]);

  const findNearby = useCallback(() => {
    const geolocation = globalThis?.navigator?.geolocation;
    if (!geolocation) {
      showNotice('La géolocalisation n’est pas disponible dans ce navigateur.');
      return;
    }
    setLocating(true);
    geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({ latitude: coords.latitude, longitude: coords.longitude });
        setLocating(false);
      },
      (error) => {
        setLocating(false);
        showNotice(error?.code === 1
          ? 'Autorisez la localisation pour afficher les adresses africaines près de vous.'
          : 'Impossible de récupérer votre position. Vous pouvez aussi rechercher une ville.');
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }
    );
  }, [showNotice]);

  const openPlace = useCallback((place) => {
    if (place.source === 'afroeat-partner') {
      router.push({ pathname: '/restaurant/[id]', params: { id: String(place._id) } });
      return;
    }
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
            <View>
              <Text style={styles.brandName}>AFROEAT</Text>
              <Text style={styles.brandTagline}>LES SAVEURS DE CHEZ NOUS</Text>
            </View>
          </Pressable>

          {!compactNav ? (
            <View style={styles.nav}>
              <Pressable onPress={() => openExplorer()}><Text style={styles.navText}>Explorer</Text></Pressable>
              <Pressable onPress={() => openExplorer('Africaine')}><Text style={styles.navText}>Restaurants</Text></Pressable>
              <Pressable onPress={() => openExplorer('Épicerie')}><Text style={styles.navText}>Épiceries</Text></Pressable>
              <Pressable onPress={() => openExplorer('Boutique')}><Text style={styles.navText}>Boutiques afro</Text></Pressable>
              <Pressable onPress={() => scrollToSection('origines')}><Text style={styles.navText}>Nos cuisines</Text></Pressable>
            </View>
          ) : null}

          <View style={styles.headerActions}>
            <Pressable style={styles.cartButton} onPress={() => router.push('/cart')} accessibilityRole="button" accessibilityLabel={t('cart.title')}>
              <Ionicons name="bag-handle-outline" size={20} color={COLORS.ink} />
              {cartCount > 0 ? <View style={styles.cartBadge}><Text style={styles.cartBadgeText}>{cartCount > 99 ? '99+' : cartCount}</Text></View> : null}
            </Pressable>
            {auth.loading ? (
              <View style={[styles.accountPlaceholder, compactActions && styles.accountPlaceholderCompact]} />
            ) : auth.isAuthenticated ? (
              isAdminUser ? (
                <Pressable style={styles.accountButton} onPress={() => router.push('/admin')} accessibilityRole="link">
                  <Ionicons name="shield-checkmark-outline" size={18} color={COLORS.ink} />
                {!compactActions ? <Text style={styles.accountButtonText}>{t('nav.administration')}</Text> : null}
                </Pressable>
              ) : (
              <Pressable style={styles.accountButton} onPress={() => router.push('/profile')}>
                <Ionicons name="person-circle-outline" size={18} color={COLORS.ink} />
                {!compactActions ? <Text style={styles.accountButtonText}>{userName || 'Mon compte'}</Text> : null}
              </Pressable>
              )
            ) : (
              <>
                {!compactActions ? <Pressable style={styles.loginButton} onPress={() => router.push('/auth/login?role=client')}><Text style={styles.loginButtonText}>Connexion</Text></Pressable> : null}
                <Pressable style={[styles.signupButton, compactActions && styles.signupButtonCompact]} onPress={() => router.push('/auth/register-client')}><Text style={styles.signupButtonText}>S’inscrire</Text></Pressable>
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
            <Pressable onPress={() => openExplorer()}><Text style={styles.navText}>Explorer</Text></Pressable>
            <Pressable onPress={() => openExplorer('Africaine')}><Text style={styles.navText}>Restaurants</Text></Pressable>
            <Pressable onPress={() => openExplorer('Épicerie')}><Text style={styles.navText}>Épiceries</Text></Pressable>
            <Pressable onPress={() => openExplorer('Boutique')}><Text style={styles.navText}>Boutiques afro</Text></Pressable>
            <Pressable onPress={() => scrollToSection('origines')}><Text style={styles.navText}>Nos cuisines</Text></Pressable>
          </ScrollView>
        ) : null}

        <View style={[styles.hero, compact && styles.heroCompact]}>
          <Image source={{ uri: HERO_IMAGE }} style={[styles.heroImage, compact && styles.heroImageCompact]} contentFit="cover" transition={180} />
          <View style={[styles.heroShade, compact && styles.heroShadeCompact]} />
          <HeroVideo compact={compact} />
          <View style={[styles.heroCopy, compact && styles.heroCopyCompact]}>
            <View style={styles.eyebrowRow}>
              <View style={styles.eyebrowDot} />
              <Text style={styles.eyebrow}>LES SAVEURS DE CHEZ NOUS, EN UN CLIC</Text>
            </View>
            <Text role="heading" aria-level={1} style={[styles.heroTitle, compact && styles.heroTitleCompact]}>
              Les saveurs d’Afrique, <Text style={styles.heroTitleAccent}>à portée de clic.</Text>
            </Text>
            <Text style={styles.heroDescription}>
              Commandez auprès des restaurants partenaires disponibles, ou découvrez les épiceries et commerces africains près de chez vous.
            </Text>

            <View style={[styles.searchForm, compact && styles.searchFormCompact]}>
              <View style={[styles.searchInputWrap, compact && styles.searchInputWrapCompact]}>
                <Ionicons name="search-outline" size={20} color={COLORS.muted} />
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
                {search ? <Pressable onPress={() => setSearch('')} accessibilityLabel="Effacer la recherche"><Ionicons name="close-circle" size={18} color={COLORS.muted} /></Pressable> : null}
              </View>
              <Pressable style={styles.searchButton} onPress={() => openExplorer('', search.trim())} accessibilityRole="button">
                <Text style={styles.searchButtonText}>Explorer</Text>
                <Ionicons name="arrow-forward" size={17} color={COLORS.ink} />
              </Pressable>
            </View>

            <View style={[styles.heroCtas, compact && styles.heroCtasCompact]}>
              <Pressable
                style={styles.heroOrderButton}
                onPress={() => openExplorer('Africaine', '', true)}
                accessibilityRole="button"
                accessibilityLabel="Découvrir les restaurants partenaires pour commander"
              >
                <Ionicons name="restaurant-outline" size={18} color={COLORS.ink} />
                <Text style={styles.heroOrderButtonText}>Voir les restaurants pour commander</Text>
                <Ionicons name="arrow-forward" size={16} color={COLORS.ink} />
              </Pressable>
              <Pressable
                style={styles.heroPartnerLink}
                onPress={() => router.push('/partner-apply')}
                accessibilityRole="link"
              >
                <Text style={styles.heroPartnerLinkText}>Vous êtes commerçant ? Rejoignez-nous</Text>
              </Pressable>
            </View>
            <Text style={styles.heroAvailabilityNote}>
              La commande en ligne est proposée uniquement par les partenaires qui l’ont activée.
            </Text>

            <Pressable style={styles.locationAction} onPress={findNearby} disabled={locating} accessibilityRole="button">
              <Ionicons name="navigate-outline" size={16} color="#EAB02F" />
              <Text style={styles.locationActionText}>Trouver les adresses africaines autour de moi</Text>
            </Pressable>
          </View>
          <View style={styles.heroImageCaption}>
            <Ionicons name="restaurant-outline" size={16} color="#EAB02F" />
            <Text style={styles.heroImageCaptionText}>Restaurants & commerces africains</Text>
          </View>
          <View style={styles.heroOrnament} />
        </View>

        <View style={styles.marqueeWrap}>
          <DishMarquee />
        </View>

        <View style={[styles.content, compact && styles.contentCompact]}>
          <View style={[styles.trustRow, compact && styles.trustRowCompact]}>
            <View style={styles.trustItem}><Ionicons name="earth-outline" size={19} color={COLORS.gold} /><Text style={styles.trustText}>Des cuisines de tout le continent</Text></View>
            <View style={styles.trustItem}><Ionicons name="location-outline" size={19} color={COLORS.gold} /><Text style={styles.trustText}>Des adresses proches de vous</Text></View>
            <View style={styles.trustItem}><Ionicons name="storefront-outline" size={19} color={COLORS.gold} /><Text style={styles.trustText}>Restaurants, épiceries & boutiques</Text></View>
            <View style={styles.trustItem}><Ionicons name="shield-checkmark-outline" size={19} color={COLORS.gold} /><Text style={styles.trustText}>{tl('landing.trustSecure')}</Text></View>
          </View>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionEyebrow}>DÉCOUVREZ AFROEAT</Text>
            <Text role="heading" aria-level={2} style={styles.sectionTitle}>Découvrez. Choisissez. <Text style={styles.sectionTitleAccent}>Commandez.</Text></Text>
            <Text style={styles.sectionSubtitle}>Commandez chez les restaurants partenaires proposant ce service et explorez l’annuaire des commerces africains de votre région.</Text>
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
                  <Image source={{ uri: offer.image }} style={styles.offerImage} contentFit="cover" transition={180} />
                  <View style={styles.offerImageShade} />
                  <View style={styles.offerIcon}><Ionicons name={offer.icon} size={20} color={COLORS.ink} /></View>
                </View>
                <View style={styles.offerBody}>
                  <Text style={styles.offerTitle}>{offer.title}</Text>
                  <Text style={styles.offerDescription}>{offer.description}</Text>
                  <View style={styles.offerLink}><Text style={styles.offerLinkText}>{offer.action}</Text><Ionicons name="arrow-forward" size={16} color={COLORS.gold} /></View>
                </View>
              </Pressable>
            ))}
          </View></Reveal>

          <View style={styles.nearbySection}>
            <View style={[styles.nearbyHeading, compact && styles.nearbyHeadingCompact]}>
              <View style={styles.nearbyHeadingCopy}>
                <Text style={styles.sectionEyebrow}>AUTOUR DE VOUS</Text>
                <Text style={styles.nearbyTitle}>Les adresses africaines à découvrir</Text>
                <Text style={styles.nearbySubtitle}>{tl('landing.nearbyDescription')}</Text>
              </View>
              <Pressable style={styles.nearbyButton} onPress={findNearby} disabled={nearbyLoading}>
                {nearbyLoading ? <ActivityIndicator size="small" color={COLORS.ink} /> : <Ionicons name="locate-outline" size={17} color={COLORS.ink} />}
                <Text style={styles.nearbyButtonText}>{nearbyLoading ? 'Recherche…' : 'Autour de moi'}</Text>
              </Pressable>
            </View>

            <View style={styles.distanceRow}>
              <Text style={styles.distanceLabel}>Rayon</Text>
              {NEARBY_RADIUS_OPTIONS.map((km) => (
                <Pressable key={km} style={[styles.distanceChip, distance === km && styles.distanceChipActive]} onPress={() => changeDistance(km)} accessibilityRole="button" accessibilityState={{ selected: distance === km }}>
                  <Text style={[styles.distanceChipText, distance === km && styles.distanceChipTextActive]}>{km} km</Text>
                </Pressable>
              ))}
            </View>

            {current?.incomplete ? <Text accessibilityLiveRegion="polite" style={styles.nearbySubtitle}>{tl('map.nearbyLoadError')}</Text> : null}
            {nearby.length > 0 ? (
              <View style={[styles.nearbyGrid, compact && styles.nearbyGridCompact]}>
                {nearby.slice(0, 6).map((place) => (
                  <Pressable key={`${place.source}-${place.id || place.osmId}`} style={({ pressed }) => [styles.placeCard, { width: compact ? '100%' : tablet ? '48.5%' : '31.8%', minWidth: compact ? 0 : 235 }, pressed && styles.offerCardPressed]} onPress={() => openPlace(place)} accessibilityRole="button">
                    <View style={styles.placeLogoWrap}>
                      <PlaceLogo place={place} size={80} />
                    </View>
                    <View style={styles.placeBody}>
                      <Text style={styles.placeTypeInline}>{place.source === 'afroeat-partner' ? tl('explore.partnerBadge') : getCategoryLabel(place)}</Text>
                      <Text style={styles.placeName} numberOfLines={1}>{place.name}</Text>
                      <Text style={styles.placeAddress} numberOfLines={1}>{place.address || place.city || place.country || 'Adresse répertoriée'}</Text>
                      {place.distanceKm != null ? <Text style={styles.placeDistance}>{Number(place.distanceKm).toFixed(1)} km</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : nearbyLoading ? (
              <Text accessibilityLiveRegion="polite" style={styles.nearbySubtitle}>{tl('explore.publicSearchLoading')}</Text>
            ) : current?.incomplete ? null : (
              <View style={[styles.nearbyEmpty, compact && styles.nearbyEmptyCompact]}>
                <View style={styles.nearbyEmptyIcon}><Ionicons name={nearbySearched ? 'search-outline' : 'map-outline'} size={23} color={COLORS.gold} /></View>
                <View style={styles.nearbyEmptyCopy}>
                  <Text style={styles.nearbyEmptyTitle}>{nearbySearched ? 'Aucune adresse trouvée dans ce rayon' : 'L’annuaire se révèle selon votre position'}</Text>
                  <Text style={styles.nearbyEmptyText}>{nearbySearched ? 'Essayez un rayon plus large ou relancez la recherche depuis Explorer.' : 'Autorisez la localisation pour voir les restaurants, épiceries et commerces africains réellement répertoriés autour de vous.'}</Text>
                </View>
                <Pressable style={styles.nearbyEmptyAction} onPress={() => openExplorer()}><Text style={styles.nearbyEmptyActionText}>Explorer l’annuaire</Text><Ionicons name="arrow-forward" size={15} color={COLORS.gold} /></Pressable>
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
                      <View style={styles.regionArrow}><Ionicons name="arrow-forward" size={18} color={COLORS.ink} /></View>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          </View></Reveal>

          <Reveal>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionEyebrow}>{tl('landing.stepsEyebrow')}</Text>
              <Text role="heading" aria-level={2} style={styles.sectionTitle}>{tl('landing.stepsTitle')}</Text>
            </View>
            <View style={[styles.stepsRow, compact && styles.stepsRowCompact]}>
              {[1, 2, 3].map((n) => (
                <View key={n} style={[styles.stepCard, compact && styles.stepCardCompact]}>
                  <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{n}</Text></View>
                  <Text role="heading" aria-level={3} style={styles.stepTitle}>{tl(`landing.step${n}Title`)}</Text>
                  <Text style={styles.stepText}>{tl(`landing.step${n}Text`)}</Text>
                </View>
              ))}
            </View>
          </Reveal>

          <Reveal>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionEyebrow}>{tl('landing.faqEyebrow')}</Text>
              <Text role="heading" aria-level={2} style={styles.sectionTitle}>{tl('landing.faqTitle')}</Text>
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
                      <Ionicons name={open ? 'remove' : 'add'} size={22} color={COLORS.gold} />
                    </Pressable>
                    {open ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
                  </View>
                );
              })}
            </View>
          </Reveal>

          <Reveal><View style={[styles.partnerBanner, compact && styles.partnerBannerCompact]}>
            <View style={styles.partnerBannerIcon}><Ionicons name="storefront-outline" size={26} color={COLORS.gold} /></View>
            <View style={styles.partnerBannerCopy}>
              <Text style={styles.partnerBannerEyebrow}>VOUS ÊTES COMMERÇANT ?</Text>
              <Text style={styles.partnerBannerTitle}>Développez votre activité avec AFROEAT.</Text>
              <Text style={styles.partnerBannerText}>Restaurant, épicerie, salon ou boutique afro ? Déposez votre candidature pour rejoindre notre plateforme. Notre équipe étudie chaque demande.</Text>
            </View>
            <Pressable style={styles.partnerBannerButton} onPress={() => router.push('/partner-apply')} accessibilityRole="link">
              <Text style={styles.partnerBannerButtonText}>Déposer ma candidature</Text>
              <Ionicons name="arrow-forward" size={17} color={COLORS.ink} />
            </Pressable>
          </View></Reveal>
        </View>

        <View style={[styles.footer, compact && styles.footerCompact]}>
          <View style={styles.footerBrand}><Text style={styles.footerBrandName}>AFROEAT</Text><Text style={styles.footerTagline}>Les saveurs de chez nous, chez vous.</Text></View>
          <View style={styles.footerLinks}>
            <Link href="/(tabs)/explore" style={styles.footerLink}>Restaurants</Link>
            <Link href={{ pathname: '/(tabs)/explore', params: { category: 'Épicerie' } }} style={styles.footerLink}>Épiceries</Link>
            <Link href={{ pathname: '/(tabs)/explore', params: { category: 'Boutique' } }} style={styles.footerLink}>Commerces africains</Link>
            <Link href="/partner-apply" style={styles.footerLink}>Devenir partenaire</Link>
            <Link href="/legal/privacy" style={styles.footerLink}>Confidentialité</Link>
            <Link href="/legal/terms" style={styles.footerLink}>Conditions</Link>
          </View>
          <Text style={styles.footerCopy}>© {new Date().getFullYear()} AFROEAT</Text>
        </View>
      </ScrollView>

      {compact ? (
        <View style={styles.stickyCta} pointerEvents="box-none">
          <Pressable
            style={styles.stickyCtaButton}
            onPress={() => openExplorer('Africaine', '', true)}
            accessibilityRole="button"
          >
            <Text style={styles.stickyCtaText}>{tl('landing.stickyCta')}</Text>
            <Ionicons name="arrow-forward" size={17} color={COLORS.ink} />
          </Pressable>
        </View>
      ) : null}

      {notice ? (
        <View style={styles.notice} accessibilityRole="alert"><Ionicons name="information-circle-outline" size={18} color="#EAB02F" /><Text style={styles.noticeText}>{notice}</Text></View>
      ) : null}
    </View>
  );
}

const scrollToSection = (id) => {
  if (typeof document !== 'undefined') document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const COLORS = {
  paper: '#FBF6EC',
  cream: '#FBF6EC',
  ink: '#0D1C11',
  cocoa: '#084424',
  gold: '#EAB02F',
  goldLight: '#EAB02F',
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
  loading: { flex: 1, minHeight: 500, justifyContent: 'center', alignItems: 'center', gap: 12, backgroundColor: COLORS.paper },
  loadingText: { color: COLORS.muted, fontSize: 14 },
  header: { width: '100%', maxWidth: 1440, minHeight: 82, paddingHorizontal: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.paper, zIndex: 5 },
  headerCompact: { minHeight: 68, paddingHorizontal: 16 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 185 },
  brandCompact: { minWidth: 0, gap: 7 },
  logo: { width: 42, height: 42, borderRadius: 13 },
  brandName: { fontSize: 18, fontWeight: '900', letterSpacing: 2.5, color: COLORS.ink },
  brandTagline: { marginTop: 2, fontSize: 8, fontWeight: '700', letterSpacing: 1.25, color: COLORS.gold },
  nav: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 27 },
  navText: { color: COLORS.ink, fontSize: 13, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cartButton: { position: 'relative', width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  cartBadge: { position: 'absolute', top: -3, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gold },
  cartBadgeText: { color: COLORS.cream, fontSize: 9, fontWeight: '800' },
  loginButton: { height: 42, paddingHorizontal: 17, alignItems: 'center', justifyContent: 'center' },
  loginButtonText: { color: COLORS.ink, fontSize: 13, fontWeight: '700' },
  accountButton: { height: 42, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 9, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  accountButtonText: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  signupButton: { minHeight: 42, paddingHorizontal: 18, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.gold },
  signupButtonCompact: { minHeight: 38, paddingHorizontal: 11 },
  signupButtonText: { color: COLORS.cream, fontSize: 12, fontWeight: '800' },
  mobileNavScroll: { width: '100%', flexGrow: 0, borderBottomWidth: 1, borderBottomColor: COLORS.border, backgroundColor: COLORS.paper },
  mobileNav: { minWidth: '100%', paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 26 },
  hero: { width: '100%', minHeight: 'clamp(640px, 46vw, 820px)', paddingVertical: 68, paddingHorizontal: 'max(36px, calc((100% - 1300px) / 2 + 36px))', justifyContent: 'center', backgroundColor: COLORS.cocoa, overflow: 'hidden', position: 'relative' },
  heroImage: { position: 'absolute', right: 0, top: 0, bottom: 0, width: '50%', height: '100%', opacity: 0.68 },
  heroImageCompact: { width: '100%', opacity: 0.34 },
  heroShade: { position: 'absolute', top: 0, bottom: 0, right: '25%', width: '30%', backgroundColor: 'rgba(8,68,36,0.64)' },
  heroShadeCompact: { left: 0, right: 0, width: '100%', backgroundColor: 'rgba(8,68,36,0.6)' },
  heroCopy: { width: '60%', maxWidth: 760, zIndex: 2 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 19 },
  eyebrowDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.goldLight },
  eyebrow: { fontSize: 10, letterSpacing: 2, color: COLORS.goldLight, fontWeight: '800' },
  heroTitle: { maxWidth: 720, fontSize: 58, lineHeight: 66, color: COLORS.cream, fontFamily: BrandFonts.display, letterSpacing: -1.5 },
  heroTitleAccent: { color: COLORS.goldLight, fontStyle: 'italic' },
  heroDescription: { maxWidth: 570, marginTop: 16, color: '#F3E7CA', fontSize: 15, lineHeight: 25 },
  searchForm: { maxWidth: 750, marginTop: 31, padding: 7, flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 10, backgroundColor: COLORS.card },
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
  heroAvailabilityNote: { marginTop: 12, maxWidth: 520, color: '#F3E7CA', fontSize: 11, lineHeight: 17 },
  locationAction: { alignSelf: 'flex-start', marginTop: 17, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 8 },
  locationActionText: { color: COLORS.cream, fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
  heroImageCaption: { position: 'absolute', bottom: 29, right: 45, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 2 },
  heroImageCaptionText: { color: COLORS.cream, fontSize: 11, fontWeight: '700' },
  heroOrnament: { position: 'absolute', width: 260, height: 260, borderRadius: 130, borderWidth: 1, borderColor: 'rgba(201,161,74,0.22)', right: '40%', top: -145 },
  content: { width: '100%', maxWidth: 1300, paddingHorizontal: 36 },
  stepsRow: { marginTop: 26, flexDirection: 'row', gap: 20 },
  stepsRowCompact: { flexDirection: 'column', gap: 14 },
  stepCard: { flex: 1, padding: 24, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  stepCardCompact: { flex: 0 },
  stepNumber: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.cocoa },
  stepNumberText: { color: COLORS.gold, fontSize: 17, fontWeight: '800' },
  stepTitle: { marginTop: 14, color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 22, lineHeight: 28 },
  stepText: { marginTop: 6, color: COLORS.muted, fontSize: 15, lineHeight: 23 },
  faqList: { marginTop: 22, maxWidth: 860, width: '100%', alignSelf: 'center' },
  faqItem: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  faqQuestion: { minHeight: 56, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  faqQuestionText: { flex: 1, color: COLORS.ink, fontSize: 17, lineHeight: 24, fontWeight: '700' },
  faqAnswer: { paddingBottom: 18, paddingRight: 36, color: COLORS.muted, fontSize: 15, lineHeight: 24 },
  stickyCta: { position: 'fixed', left: 16, right: 16, bottom: 16, zIndex: 12, alignItems: 'center' },
  stickyCtaButton: { minHeight: 52, width: '100%', maxWidth: 480, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 12, backgroundColor: COLORS.goldLight, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  stickyCtaText: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
  contentCompact: { paddingHorizontal: 20 },
  trustRow: { paddingVertical: 25, flexDirection: 'row', justifyContent: 'space-around', flexWrap: 'wrap', gap: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  trustRowCompact: { flexDirection: 'column', gap: 12 },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trustText: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },
  sectionHeading: { maxWidth: 740, marginTop: 70, marginBottom: 28 },
  sectionEyebrow: { color: COLORS.gold, fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  sectionTitle: { marginTop: 9, color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 38, lineHeight: 45 },
  sectionTitleAccent: { color: COLORS.gold, fontStyle: 'italic' },
  sectionSubtitle: { marginTop: 9, maxWidth: 640, color: COLORS.muted, fontSize: 13, lineHeight: 21 },
  offerGrid: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  offerGridCompact: { flexDirection: 'column', gap: 15 },
  offerGridTablet: { justifyContent: 'space-between', gap: 14 },
  offerCard: { overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, backgroundColor: COLORS.card, marginBottom: 2 },
  offerCardPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  offerImageWrap: { height: 185, position: 'relative', backgroundColor: COLORS.surface },
  offerImage: { width: '100%', height: '100%' },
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
  placeCard: { width: '31.8%', minWidth: 235, overflow: 'hidden', borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingVertical: 12 },
  placeLogoWrap: { alignItems: 'center', justifyContent: 'center' },
  placeTypeInline: { color: COLORS.gold, fontSize: 9, fontWeight: '800', marginBottom: 4 },
  placeImageWrap: { height: 145, position: 'relative', backgroundColor: '#F3E7CA' },
  placeImage: { width: '100%', height: '100%' },
  placeFallback: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  placeType: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 5, backgroundColor: COLORS.card },
  placeTypeText: { color: COLORS.ink, fontSize: 9, fontWeight: '800' },
  placeBody: { flex: 1, padding: 13 },
  placeName: { color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 16 },
  placeAddress: { marginTop: 5, color: COLORS.muted, fontSize: 10 },
  placeDistance: { marginTop: 8, color: COLORS.gold, fontSize: 10, fontWeight: '800' },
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
  partnerBannerEyebrow: { color: COLORS.gold, fontSize: 9, fontWeight: '800', letterSpacing: 1.6 },
  partnerBannerTitle: { marginTop: 7, color: COLORS.ink, fontFamily: BrandFonts.display, fontSize: 21 },
  partnerBannerText: { marginTop: 5, color: COLORS.muted, fontSize: 11, lineHeight: 17 },
  partnerBannerButton: { minHeight: 43, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 7, backgroundColor: COLORS.goldLight },
  partnerBannerButtonText: { color: COLORS.ink, fontSize: 10, fontWeight: '800' },
  footer: { width: '100%', paddingHorizontal: 42, paddingVertical: 38, backgroundColor: COLORS.cocoa },
  footerCompact: { paddingHorizontal: 20 },
  footerBrandName: { color: COLORS.cream, fontSize: 17, fontWeight: '900', letterSpacing: 3 },
  footerTagline: { marginTop: 6, color: '#606D5D', fontSize: 11 },
  footerLinks: { marginTop: 24, flexDirection: 'row', flexWrap: 'wrap', gap: 21 },
  footerLink: { color: '#F3E7CA', fontSize: 10 },
  footerCopy: { marginTop: 24, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#0D1C11', color: '#606D5D', fontSize: 9 },
  notice: { position: 'absolute', bottom: 24, left: 20, right: 20, maxWidth: 540, minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 8, backgroundColor: COLORS.cocoa, elevation: 8, zIndex: 20 },
  noticeText: { color: COLORS.cream, fontSize: 11, flex: 1, lineHeight: 16 },
  heroCompact: { minHeight: 520, paddingHorizontal: 22, paddingVertical: 42, justifyContent: 'flex-end' },
  heroCopyCompact: { width: '100%' },
  marqueeWrap: { backgroundColor: '#FBF6EC', paddingVertical: 10, width: '100%', maxWidth: '100%', overflow: 'hidden', alignSelf: 'stretch' },
  heroTitleCompact: { fontSize: 39, lineHeight: 46 },
  // Sur téléphone le formulaire est transparent : le champ garde son propre fond clair (texte lisible sur le vert).
  // Colonne : sans hauteur explicite le champ (flex: 1) s'effondre en fine pastille.
  searchInputWrapCompact: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%', height: 50, backgroundColor: COLORS.card, borderRadius: 10 },
  searchFormCompact: { flexDirection: 'column', alignItems: 'stretch', backgroundColor: 'transparent', padding: 0 },
});
