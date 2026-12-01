import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import useReduceMotion from '../hooks/use-reduce-motion';

/**
 * Apparition douce d'une section quand elle entre à l'écran (fondu + léger glissement, sur le processeur graphique :
 * seules les propriétés opacity et transform changent, donc aucun décalage de mise en page).
 * Sans animation si « réduire les animations » est activé, ou si le navigateur ne sait pas observer l'écran.
 */
export default function Reveal({ children, style, delay = 0, distance = 28 }) {
  const reduceMotion = useReduceMotion();
  const ref = useRef(null);
  const supported = typeof IntersectionObserver !== 'undefined';
  const [shown, setShown] = useState(!supported);

  useEffect(() => {
    if (shown || reduceMotion) return undefined;
    const node = ref.current;
    if (!node || typeof node.getBoundingClientRect !== 'function') {
      setShown(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shown, reduceMotion]);

  const visible = shown || reduceMotion;

  return (
    <View
      ref={ref}
      style={[
        style,
        {
          opacity: visible ? 1 : 0,
          transform: [{ translateY: visible ? 0 : distance }],
          transitionProperty: 'opacity, transform',
          transitionDuration: reduceMotion ? '0ms' : '700ms',
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          transitionDelay: `${delay}ms`,
        },
      ]}
    >
      {children}
    </View>
  );
}
