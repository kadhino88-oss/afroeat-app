import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';

// Modèle HTML de chaque page, appliqué à l'export statique (une page HTML par route, lue sans JavaScript par les moteurs
// de recherche et les aperçus de partage). Les titres et descriptions propres à une page se posent avec <Head> de expo-router/head.
const SITE_URL = 'https://afroeat-app.vercel.app';

const STRUCTURED_DATA = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'AfroEat',
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icon-512.png`,
      description: 'Plateforme de commande en ligne et annuaire de restaurants, épiceries et commerces africains.',
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: 'AfroEat',
      inLanguage: 'fr',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
});

export default function Root({ children }) {
  // Nœuds posés par expo-router : script d'entrée, feuilles de style et drapeau d'hydratation. Sans eux, la page reste inerte.
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();
  return (
    <html {...htmlAttributes} lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover" />
        <title>AfroEat – Restaurants et commerces africains près de chez vous</title>
        <meta
          name="description"
          content="Trouvez des restaurants, des épiceries et des boutiques africaines près de chez vous."
        />
        <meta name="theme-color" content="#084424" />
        <meta name="robots" content="index, follow, max-image-preview:large" />

        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="AfroEat" />
        <meta property="og:locale" content="fr_FR" />
        <meta property="og:title" content="AfroEat – Les saveurs d’Afrique, à portée de clic" />
        <meta
          property="og:description"
          content="Restaurants, épiceries et commerces africains près de chez vous."
        />
        <meta property="og:image" content={`${SITE_URL}/og-image.jpg`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="AfroEat – Les saveurs de chez nous, chez vous" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="AfroEat – Les saveurs d’Afrique, à portée de clic" />
        <meta name="twitter:description" content="Restaurants, épiceries et commerces africains près de chez vous." />
        <meta name="twitter:image" content={`${SITE_URL}/og-image.jpg`} />

        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="AfroEat" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="apple-touch-icon" href="/icon-512.png" />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />

        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />

        {/* Laisser le pré-rendu lisible si le bundle est lent ou indisponible. La courte attente CSS ne dépend pas de React. */}
        <style dangerouslySetInnerHTML={{ __html: '#root{box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);transition:opacity .2s ease}html:not(.hydrated) #root{opacity:0;animation:afroeat-reveal 1ms steps(1,end) 700ms forwards}@keyframes afroeat-reveal{to{opacity:1}}@media (prefers-reduced-motion:reduce){#root{transition:none}html:not(.hydrated) #root{opacity:1;animation:none}}' }} />
        <noscript dangerouslySetInnerHTML={{ __html: '<style>html:not(.hydrated) #root{opacity:1!important;animation:none!important}</style>' }} />

        {/* Réinitialisation de style recommandée pour react-native-web : corps de page sans défilement, racine pleine hauteur. */}
        <ScrollViewStyleReset />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        <noscript>Activez JavaScript pour utiliser AfroEat.</noscript>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
