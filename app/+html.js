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
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>AfroEat – Restaurants et commerces africains près de chez vous</title>
        <meta
          name="description"
          content="Commandez auprès de restaurants africains partenaires (livraison ou à emporter, paiement sécurisé) et trouvez épiceries et boutiques afro près de chez vous."
        />
        <meta name="theme-color" content="#084424" />
        <meta name="robots" content="index, follow, max-image-preview:large" />

        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="AfroEat" />
        <meta property="og:locale" content="fr_FR" />
        <meta property="og:title" content="AfroEat – Les saveurs d’Afrique, à portée de clic" />
        <meta
          property="og:description"
          content="Restaurants partenaires, épiceries et commerces africains près de chez vous. Paiement sécurisé, livraison ou à emporter."
        />
        <meta property="og:image" content={`${SITE_URL}/og-image.jpg`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="AfroEat – Les saveurs de chez nous, chez vous" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="AfroEat – Les saveurs d’Afrique, à portée de clic" />
        <meta name="twitter:description" content="Restaurants partenaires, épiceries et commerces africains près de chez vous." />
        <meta name="twitter:image" content={`${SITE_URL}/og-image.jpg`} />

        <link rel="apple-touch-icon" href="/icon-512.png" />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />

        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: STRUCTURED_DATA }} />

        {/* Invisible tant que l'application n'est pas prête (classe « hydrated » posée par app/_layout.js) ; visible sans JavaScript. */}
        <style dangerouslySetInnerHTML={{ __html: '#root{transition:opacity .2s ease}html:not(.hydrated) #root{opacity:0}' }} />
        <noscript dangerouslySetInnerHTML={{ __html: '<style>html:not(.hydrated) #root{opacity:1!important}</style>' }} />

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
