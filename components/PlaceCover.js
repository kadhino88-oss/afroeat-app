import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import MerchantLogo from './MerchantLogo';
import ownMedia from '../services/ownMedia.cjs';

/**
 * Visuel d'un commerce répertorié : sa vraie image de présentation (reprise de son site) si elle existe,
 * sinon un panneau clair aux couleurs AFROEAT avec son logo (ou l'icône de sa catégorie), jamais un bloc noir.
 */
const TINTS = [
  ['#F3E7CA', '#E9D3A3'],
  ['#E6EFE6', '#CFE0CF'],
  ['#F6E1D7', '#EBC4B1'],
  ['#EFE8DC', '#DDD0BA'],
];

const tintFor = (name) => {
  const text = String(name || '');
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return TINTS[hash % TINTS.length];
};

// Same logo treatment for public listings, official profiles and headers.
export function PlaceLogo({ place, size = 84 }) {
  return <MerchantLogo source={ownMedia.merchantLogoSource(place, place?.logoUrl)} uri={place?.logoUrl} size={size} category={place?.category} />;
}

export default function PlaceCover({ place, style, markSize = 84, source, badge = false }) {
  const uri = String(place?.imageUrl || '').trim();
  const selected = source === undefined ? ownMedia.merchantCoverSource(place, uri) : source;
  const key = typeof selected === 'number' ? String(selected) : String(selected?.uri || 'none');
  return <CoverContent key={key} place={place} style={style} markSize={markSize} source={selected} badge={badge} />;
}
function CoverContent({ place, style, markSize, source, badge }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const web = Platform.OS === 'web';
  const [base, accent] = tintFor(place?.name);

  if (source && !imageFailed) {
    return (
      <View style={[styles.fill, style, { overflow: 'hidden', backgroundColor: base }]}>
        {web && !imageLoaded ? <FallbackVisual place={place} markSize={markSize} base={base} accent={accent} style={StyleSheet.absoluteFillObject} /> : null}
        <Image
          source={source}
          style={styles.fill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={web ? 0 : 180}
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageFailed(true)}
        />
        {badge && (!web || imageLoaded) ? <View style={styles.imageBadge}><PlaceLogo place={place} size={48} /></View> : null}
      </View>
    );
  }

  return <FallbackVisual place={place} markSize={markSize} base={base} accent={accent} style={style} />;
}

function FallbackVisual({ place, markSize, base, accent, style }) {
  return (
    <View style={[styles.fill, styles.panel, { backgroundColor: base }, style]}>
      <View style={[styles.circle, styles.circleTop, { backgroundColor: accent }]} />
      <View style={[styles.circle, styles.circleBottom, { backgroundColor: accent }]} />
      <View style={styles.markShadow}>
        <PlaceLogo place={place} size={markSize} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  panel: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  circle: { position: 'absolute', width: 220, height: 220, borderRadius: 110, opacity: 0.55 },
  circleTop: { top: -120, right: -60 },
  circleBottom: { bottom: -140, left: -70 },
  imageBadge: { position: 'absolute', bottom: 10, left: 10 },
  markShadow: {
    borderRadius: 24,
    shadowColor: '#0D1C11',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
});
