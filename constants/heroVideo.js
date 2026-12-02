'use strict';

// Vidéo de fond de l'accueil (web). Tant que `sources` est vide, l'accueil garde l'image fixe actuelle :
// aucun lecteur n'est chargé, aucun octet vidéo n'est téléchargé.
//
// Pour activer la vidéo : déposer les fichiers dans `public/media/` puis les lister ici, du plus léger au plus
// compatible (WebM en premier, MP4 H.264 en secours). Viser moins de 4 Mo au total pour ne pas ralentir la page.
//   sources: [
//     { src: '/media/afroeat-hero.webm', type: 'video/webm' },
//     { src: '/media/afroeat-hero.mp4', type: 'video/mp4' },
//   ],
//   poster: '/media/afroeat-hero-poster.jpg',   // image affichée avant la lecture (et pour le plus gros élément visible)
//   hasAudio: true,                             // true seulement si la vidéo a une piste son : affiche le bouton « son »
// Film de 15 s généré avec Canva (personnages fictifs, musique originale d'inspiration afrobeat). Voir docs/SEO_CRO_AUDIT.md.
const HERO_VIDEO = {
  sources: [
    { src: '/media/afroeat-hero.webm', type: 'video/webm' },
    { src: '/media/afroeat-hero.mp4', type: 'video/mp4' },
  ],
  poster: '/media/afroeat-hero-poster.jpg',
  hasAudio: true,
  // Version verticale 9:16 (540 px de large, 1,4 Mo) pour téléphone : un plan 16:9 recadré sur un hero haut perdrait les personnages.
  portrait: {
    sources: [
      { src: '/media/afroeat-hero-v.webm', type: 'video/webm' },
      { src: '/media/afroeat-hero-v.mp4', type: 'video/mp4' },
    ],
    poster: '/media/afroeat-hero-v-poster.jpg',
    hasAudio: true,
  },
};

// Version à jouer : verticale sur téléphone (`compact`), horizontale sinon ; repli sur l'horizontale si la verticale manque.
const pickHeroVideo = (compact) => (compact && HERO_VIDEO.portrait ? HERO_VIDEO.portrait : HERO_VIDEO);

// Pas de lecture automatique en mode économie de données ni sur une connexion très lente.
const shouldPlayHeroVideo = ({ saveData = false, effectiveType = '' } = {}) =>
  !saveData && !['slow-2g', '2g'].includes(String(effectiveType || '').toLowerCase());

module.exports = { HERO_VIDEO, pickHeroVideo, shouldPlayHeroVideo };
