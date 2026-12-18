const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const exists = (...p) => fs.existsSync(path.join(root, ...p));

// Modèle HTML de chaque page statique (export Expo Router « static ») : app/+html.js.
const html = read('app', '+html.js');
const robots = read('public', 'robots.txt');
const sitemap = read('public', 'sitemap.xml');
const landing = read('app', 'index.web.js');

const SITE_URL = (html.match(/const SITE_URL = '([^']+)'/) || [])[1];
const origin = SITE_URL ? new URL(SITE_URL).origin : null;
const meta = (attr, name) => {
  const pattern = '<meta\\s+' + attr + '="' + name + '"\\s+content=(?:"([^"]*)"|\\{`([^`]*)`\\})';
  const match = html.match(new RegExp(pattern, 'i'));
  if (!match) return null;
  return (match[1] !== undefined ? match[1] : match[2]).replace('${SITE_URL}', SITE_URL);
};

test('en-tête : langue, titre, description, injection des ressources Expo et pas de canonique globale', () => {
  assert.match(html, /lang="fr"/);
  const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
  assert.ok(title.length >= 30 && title.length <= 70, `titre de ${title.length} caractères`);
  const description = meta('name', 'description') || '';
  assert.ok(description.length >= 70 && description.length <= 170, `description de ${description.length} caractères`);
  assert.ok(SITE_URL && SITE_URL.startsWith('https://'), 'adresse du site en https');
  assert.match(meta('name', 'robots') || '', /index/);
  // Sans ces nœuds, le HTML statique n'a ni script d'entrée ni feuille de style : la page reste inerte et invisible.
  assert.match(html, /useServerDocumentContext/);
  assert.match(html, /\{headNodes\}/);
  assert.match(html, /\{bodyNodes\}/);
  // Le modèle est partagé par toutes les pages : une canonique ici les ferait toutes pointer vers l'accueil.
  assert.doesNotMatch(html, /rel="canonical"/);
});

test('pré-rendu : export statique, 404 réelle, routes dynamiques et page cachée jusqu\'à l\'hydratation', () => {
  assert.equal(JSON.parse(read('app.json')).expo.web.output, 'static');
  assert.ok(!exists('public', 'index.html'), 'public/index.html remplacerait le pré-rendu');
  const vercel = JSON.parse(read('vercel.json'));
  assert.equal(vercel.cleanUrls, true);
  assert.match(vercel.buildCommand, /dist\/\+not-found\.html.*dist\/404\.html/);
  const rewrites = new Map((vercel.rewrites || []).map((r) => [r.source, r.destination]));
  for (const route of ['restaurant', 'order', 'place', 'livraison']) {
    assert.equal(rewrites.get(`/${route}/:id`), `/${route}/__id`, `réécriture /${route}/:id`);
  }
  // Une brève attente évite un flash de mise en page, sans masquer indéfiniment le pré-rendu si le bundle échoue.
  assert.match(html, /html:not\(\.hydrated\) #root\{opacity:0;animation:afroeat-reveal 1ms steps\(1,end\) 700ms forwards\}/);
  assert.match(html, /@keyframes afroeat-reveal\{to\{opacity:1\}/);
  assert.match(html, /prefers-reduced-motion:reduce/);
  assert.match(html, /<noscript[^>]*dangerouslySetInnerHTML/);
  assert.match(read('app', '_layout.js'), /classList\.add\('hydrated'\)/);
  const width = read('hooks', 'use-hydrated-window-width.js');
  assert.match(width, /useSyncExternalStore/);
  assert.match(width, /SSR_WINDOW_WIDTH/);
  assert.match(read('app', '_sitemap.js'), /not-found/);
  assert.match(read('app', 'index.web.js'), /useHydratedWindowWidth/);
  // Tout ce qui choisit sa mise en page selon la largeur utilise la largeur stable : sinon le HTML pré-rendu et le premier
  // rendu du navigateur divergent (erreur React #418 constatée en production sur les pages autres que l'accueil).
  for (const file of [['components', 'WebNavBar.web.js'], ['hooks', 'use-grid-columns.js']]) {
    const source = read(...file);
    assert.match(source, /useHydratedWindowWidth/, `${file.join('/')} doit utiliser la largeur stable`);
    assert.doesNotMatch(source, /useWindowDimensions\(\)/, `${file.join('/')} : pas de largeur brute au rendu`);
  }
  assert.match(read('app', 'index.web.js'), /searchInputWrapCompact/); // champ de recherche lisible sur téléphone
});

test('partage (Open Graph / Twitter) complet, avec une image qui existe et reste légère', () => {
  for (const property of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:image', 'og:image:alt']) {
    assert.ok(meta('property', property), `${property} manquant`);
  }
  assert.equal(meta('name', 'twitter:card'), 'summary_large_image');
  const image = meta('property', 'og:image');
  assert.ok(image.startsWith(`${origin}/`), 'og:image sur le même domaine');
  const file = path.join('public', image.slice(origin.length + 1));
  assert.ok(exists(file), `${file} introuvable`);
  assert.ok(fs.statSync(path.join(root, file)).size < 300 * 1024, 'image de partage sous 300 Ko');
});

test('données structurées : Organization et WebSite valides, liées entre elles', () => {
  const raw = (html.match(/const STRUCTURED_DATA = JSON\.stringify\((\{[\s\S]*?\n\}\));/) || [])[1];
  assert.ok(raw, 'STRUCTURED_DATA introuvable');
  // Le littéral est du JavaScript pur (avec ${SITE_URL}) : on l'évalue tel quel pour valider la structure produite.
  const data = new Function('SITE_URL', `return (${raw.slice(0, -1)});`)(SITE_URL);
  const types = data['@graph'].map((node) => node['@type']);
  assert.deepEqual(types.sort(), ['Organization', 'WebSite']);
  const org = data['@graph'].find((node) => node['@type'] === 'Organization');
  assert.ok(org.logo.startsWith(origin) && exists('public', org.logo.slice(origin.length + 1)), 'logo présent');
  // Aucune affirmation locale ou d'avis non vérifiable dans les données structurées.
  assert.doesNotMatch(JSON.stringify(data), /aggregateRating|review|streetAddress|telephone|areaServed/i);
});

test('contenu sans JavaScript : le pré-rendu contient titre, texte et vrais liens (h1 et liens dans la page)', () => {
  assert.match(landing, /aria-level=\{1\}/);
  assert.match(landing, /<Link href="\/partner-apply"/);
  assert.match(landing, /<Link href="\/\(tabs\)\/explore"/);
});

test('robots.txt : tout est ouvert sauf les espaces privés, et le sitemap est annoncé', () => {
  assert.match(robots, /^User-agent: \*/m);
  assert.match(robots, /^Allow: \/$/m);
  for (const privatePath of ['/admin', '/auth', '/account', '/profile', '/cart', '/checkout', '/payment', '/order']) {
    assert.match(robots, new RegExp(`^Disallow: ${privatePath}$`, 'm'), `${privatePath} devrait être interdit`);
  }
  // Les scripts et styles doivent rester explorables pour que les moteurs affichent la page.
  assert.doesNotMatch(robots, /^Disallow: (?:\/_expo\/?|\/)$/m);
  assert.match(robots, new RegExp(`^Sitemap: ${origin}/sitemap.xml$`, 'm'));
});

test('sitemap : adresses uniques, sur le domaine canonique, sans espace privé', () => {
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.ok(urls.length >= 3);
  assert.equal(new Set(urls).size, urls.length, 'adresses en double');
  for (const url of urls) {
    assert.ok(url.startsWith(`${origin}/`), `${url} hors du domaine canonique`);
    assert.doesNotMatch(url, /\/(admin|auth|account|profile|cart|checkout|payment|order|livraison)(\/|$)/);
  }
  assert.ok(urls.includes(`${origin}/`));
});

test('page d\'accueil : un seul titre de niveau 1, des sous-titres, FAQ structurée, vrais liens dans le pied de page', () => {
  assert.equal((landing.match(/aria-level=\{1\}/g) || []).length, 1);
  assert.ok((landing.match(/aria-level=\{2\}/g) || []).length >= 3);
  assert.match(landing, /'@type': 'FAQPage'/);
  assert.match(landing, /<Link href=/);
  assert.doesNotMatch(landing, /landing\.stickyCta/);
  // Une page en français : les nouveaux textes restent en français (pas de mélange de langues).
  assert.match(landing, /t\(key, \{ lng: 'fr' \}\)/);
  assert.doesNotMatch(landing, /\{t\('landing\./);
  // La vidéo est sous l'ombrage du texte (le texte reste lisible) et au-dessus de l'image de secours.
  // La vidéo recouvre l'image de secours et son panneau décoratif (sinon un rectangle vert se dessine sur la vidéo) ;
  // c'est son propre voile qui garde le texte lisible.
  assert.ok(landing.indexOf('<HeroVideo compact={compact} />') > landing.indexOf('styles.heroShade'));
  assert.ok(landing.indexOf('<HeroVideo compact={compact} />') < landing.indexOf('styles.heroCopy'));
});

test('régions d\'Afrique : cartes colorées avec motif, pays et plats, texte blanc lisible (contraste ≥ 4,5:1)', () => {
  const block = (landing.match(/const CUISINE_REGIONS = \[([\s\S]*?)\n\];/) || [])[1] || '';
  const entries = [...block.matchAll(/\{ title: [^\n]*?from: '(#[0-9A-Fa-f]{6})', to: '(#[0-9A-Fa-f]{6})', pattern: '(\w+)' \}/g)];
  assert.equal(entries.length, 5, 'cinq régions : Ouest, Centre, Est, Nord, Australe');
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrastWithWhite = (hex) => 1.05 / (luminance(hex) + 0.05);
  const patterns = new Set();
  for (const [, from, to, pattern] of entries) {
    // Le dégradé va de `from` (sombre) à `to` (le plus clair) : les deux doivent porter du texte blanc.
    assert.ok(contrastWithWhite(from) >= 4.5 && contrastWithWhite(to) >= 4.5, `${from} → ${to} : contraste insuffisant`);
    assert.match(landing, new RegExp(`${pattern}: tile\\(`), `motif « ${pattern} » manquant`);
    patterns.add(pattern);
  }
  assert.equal(patterns.size, 5, 'un motif différent par région');
  assert.equal((block.match(/countries: ['"]/g) || []).length, 5, 'pays cités sur chaque carte');
  assert.equal((block.match(/dishes: \[/g) || []).length, 5, 'plats cités sur chaque carte');
  assert.match(landing, /accessibilityRole="link"/); // carte cliquable annoncée comme lien
  assert.match(landing, /tl\('landing\.regionCta'\)/); // libellé du bouton traduit
});

test('transitions : apparition douce limitée à opacity/transform et désactivée si « réduire les animations »', () => {
  const reveal = read('components', 'Reveal.web.js');
  assert.match(reveal, /useReduceMotion/);
  assert.match(reveal, /transitionProperty: 'opacity, transform'/);
  assert.match(reveal, /IntersectionObserver/);
});

test('vidéo d\'accueil : budget de poids, fichiers présents, repli sans vidéo, respect des préférences', () => {
  const { HERO_VIDEO, pickHeroVideo, shouldPlayHeroVideo } = require('../constants/heroVideo');
  assert.ok(Array.isArray(HERO_VIDEO.sources));
  if (HERO_VIDEO.sources.length) {
    assert.deepEqual(HERO_VIDEO.sources.map((s) => s.type), ['video/webm', 'video/mp4'], 'WebM d\'abord, MP4 en secours');
    assert.ok(HERO_VIDEO.poster, 'image d\'attente obligatoire avec une vidéo');
  }
  // Un visiteur ne télécharge qu'une version (horizontale OU verticale) : le budget de 6 Mo s'applique à chacune.
  const check = (media, label) => {
    let total = 0;
    assert.deepEqual(media.sources.map((x) => x.type), ['video/webm', 'video/mp4'], `${label} : WebM d'abord, MP4 en secours`);
    assert.ok(media.poster, `${label} : image d'attente obligatoire`);
    for (const source of media.sources) {
      assert.match(source.type, /^video\/(mp4|webm)$/);
      assert.ok(source.src.startsWith('/media/'), 'vidéo servie depuis public/media');
      assert.ok(exists('public', source.src), `${source.src} introuvable dans public/`);
      total += fs.statSync(path.join(root, 'public', source.src)).size;
    }
    assert.ok(total <= 6 * 1024 * 1024, `${label} : ${(total / 1048576).toFixed(1)} Mo, budget de 6 Mo dépassé`);
    assert.ok(exists('public', media.poster), `${label} : image d'attente introuvable`);
    if (media.hasAudio) assert.ok(media.sources.length > 0, `${label} : bouton « son » sans vidéo`);
  };
  check(HERO_VIDEO, 'horizontale');
  assert.ok(HERO_VIDEO.portrait, 'version verticale 9:16 pour téléphone');
  check(HERO_VIDEO.portrait, 'verticale');
  assert.equal(pickHeroVideo(true), HERO_VIDEO.portrait, 'téléphone : version verticale');
  assert.equal(pickHeroVideo(false), HERO_VIDEO, 'ordinateur : version horizontale');

  assert.equal(shouldPlayHeroVideo({}), true);
  assert.equal(shouldPlayHeroVideo({ saveData: true }), false);
  assert.equal(shouldPlayHeroVideo({ effectiveType: '2g' }), false);
  assert.equal(shouldPlayHeroVideo({ effectiveType: 'slow-2g' }), false);
  assert.equal(shouldPlayHeroVideo({ effectiveType: '4g' }), true);

  const component = read('components', 'HeroVideo.web.js');
  assert.match(component, /useReduceMotion/);
  assert.match(component, /requestIdleCallback/);
  assert.match(component, /IntersectionObserver/);
  assert.match(component, /preload: 'metadata'/);
  assert.match(component, /'aria-hidden': true/);
  assert.match(component, /linear-gradient/); // voile de lisibilité sous le texte
  assert.match(component, /pickHeroVideo\(compact\)/); // téléphone : version verticale 9:16
  assert.doesNotMatch(component, /!compact/); // la vidéo joue aussi sur téléphone
  assert.match(component, /scrimTall/); // voile vertical plus couvrant : le texte occupe toute la hauteur
  assert.match(component, /objectPosition/); // cadrage qui garde les visages
});

test('textes de la page : toutes les clés « landing » existent dans les six langues', () => {
  const used = new Set([...landing.matchAll(/tl\('landing\.([A-Za-z0-9]+)'\)/g)].map((m) => m[1]));
  for (const n of [4, 5]) { used.add(`faq${n}Q`); used.add(`faq${n}A`); }
  used.add('soundOn'); used.add('soundOff');
  assert.ok(used.size >= 6);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'zh']) {
    const block = JSON.parse(read('i18n', 'locales', `${lang}.json`)).landing || {};
    for (const key of used) assert.ok(typeof block[key] === 'string' && block[key].length > 1, `${lang}.landing.${key} manquant`);
  }
});
