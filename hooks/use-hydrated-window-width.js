import { useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';

// Largeur choisie pour le pré-rendu (HTML généré à la compilation, où aucune fenêtre n'existe) : écran d'ordinateur.
export const SSR_WINDOW_WIDTH = 1440;

const subscribe = () => () => {};

/**
 * Largeur de fenêtre sûre pour le pré-rendu : pendant le pré-rendu ET le premier rendu côté navigateur (l'hydratation),
 * on utilise la même largeur de référence, donc le HTML reçu et le premier rendu concordent ; juste après, la vraie largeur
 * prend le relais. Sans cela, la mise en page (colonnes, menu, boutons) changerait entre le HTML et le navigateur.
 */
export default function useHydratedWindowWidth() {
  const { width } = useWindowDimensions();
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? width : SSR_WINDOW_WIDTH;
}
