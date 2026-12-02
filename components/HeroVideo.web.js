import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import useReduceMotion from '../hooks/use-reduce-motion';
import { pickHeroVideo, shouldPlayHeroVideo } from '../constants/heroVideo';

/**
 * Vidéo de fond de l'accueil, en grand, sous le texte. Pensée pour ne jamais gêner :
 *  - rien n'est chargé tant que `HERO_VIDEO.sources` est vide ;
 *  - lancée seulement quand le navigateur est au repos (la page et son image s'affichent d'abord) ;
 *  - jamais en mode « réduire les animations » ni en économie de données / connexion très lente ;
 *  - muette par défaut (les navigateurs bloquent le son automatique) ; bouton « son » si la vidéo en a un ;
 *  - mise en pause quand elle sort de l'écran ou que l'onglet est caché (batterie, données) ;
 *  - fondu à l'apparition : l'image fixe reste visible en dessous jusqu'à ce que la lecture démarre.
 */
export default function HeroVideo({ compact = false }) {
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const videoRef = useRef(null);
  const [allowed, setAllowed] = useState(false);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(true);

  // Éligibilité : calculée au rendu (aucune lecture si pas de vidéo configurée, « réduire les animations », économie de données).
  const media = pickHeroVideo(compact); // verticale 9:16 sur téléphone, horizontale 16:9 ailleurs
  const connection = typeof navigator !== 'undefined' ? navigator.connection : null;
  const eligible =
    typeof window !== 'undefined' &&
    media.sources.length > 0 &&
    !reduceMotion &&
    shouldPlayHeroVideo({ saveData: connection?.saveData, effectiveType: connection?.effectiveType });

  // Démarrage différé : la page et son image s'affichent d'abord, la vidéo arrive quand le navigateur est au repos.
  useEffect(() => {
    if (!eligible) return undefined;
    const start = () => setAllowed(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(start, { timeout: 1500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(start, 600);
    return () => window.clearTimeout(id);
  }, [eligible]);

  useEffect(() => {
    const video = videoRef.current;
    if (!eligible || !allowed || !video) return undefined;
    video.muted = true; // React ne pose pas l'attribut « muted » : on le force avant de lancer la lecture
    video.play?.().catch(() => {});

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) video.play?.().catch(() => {});
          else video.pause?.();
        },
        { threshold: 0.15 }
      );
      observer.observe(video);
    }
    const onVisibility = () => {
      if (document.hidden) video.pause?.();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [eligible, allowed]);

  const toggleSound = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted) video.play?.().catch(() => {});
  }, []);

  if (!eligible || !allowed) return null;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {React.createElement(
        'video',
        {
          ref: videoRef,
          autoPlay: true,
          muted: true,
          loop: true,
          playsInline: true,
          preload: 'metadata',
          poster: media.poster || undefined,
          'aria-hidden': true,
          tabIndex: -1,
          disablePictureInPicture: true,
          controlsList: 'nodownload noremoteplayback',
          onCanPlay: () => setReady(true),
          style: {
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: compact ? 'center 30%' : 'center 22%', // le recadrage sacrifie le bas du plan, les visages restent visibles
            opacity: ready ? 1 : 0,
            transition: 'opacity 900ms ease',
            pointerEvents: 'none',
          },
        },
        media.sources.map((source) =>
          React.createElement('source', { key: source.src, src: source.src, type: source.type })
        )
      )}
      {/* Voile sous le texte : le blanc reste lisible quelle que soit la vidéo (contraste visé ≥ 4,5:1). */}
      <View
        pointerEvents="none"
        style={[
          styles.scrim,
          compact ? styles.scrimTall : styles.scrimWide,
          { opacity: ready ? 1 : 0 },
        ]}
      />
      {media.hasAudio && ready ? (
        <Pressable
          onPress={toggleSound}
          accessibilityRole="button"
          accessibilityLabel={muted ? t('landing.soundOn') : t('landing.soundOff')}
          style={[styles.soundButton, compact && styles.soundButtonCompact]}
        >
          <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={22} color="#FFFFFF" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, transitionProperty: 'opacity', transitionDuration: '900ms' },
  scrimWide: {
    backgroundImage:
      'linear-gradient(90deg, rgba(5,34,18,0.88) 0%, rgba(5,34,18,0.68) 40%, rgba(5,34,18,0.4) 70%, rgba(5,34,18,0.1) 100%), linear-gradient(0deg, rgba(5,34,18,0.45) 0%, rgba(5,34,18,0) 32%)',
  },
  // Téléphone : le texte occupe toute la hauteur, donc le voile est plus couvrant (blanc lisible, contraste visé ≥ 4,5:1).
  scrimTall: {
    backgroundImage:
      'linear-gradient(180deg, rgba(5,34,18,0.8) 0%, rgba(5,34,18,0.72) 42%, rgba(5,34,18,0.5) 62%, rgba(5,34,18,0.55) 88%, rgba(5,34,18,0.85) 100%)',
  },
  soundButton: {
    position: 'absolute',
    right: 20,
    bottom: 76, // au-dessus de la légende « Restaurants & commerces africains »
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(13,28,17,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    zIndex: 6,
  },
  soundButtonCompact: { right: 14, top: 14, bottom: undefined }, // en haut : le bas est occupé par la barre d'action collée
});
