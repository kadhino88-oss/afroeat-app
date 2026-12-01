const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const exists = (...p) => fs.existsSync(path.join(root, ...p));

const html = read('public', 'index.html');
const robots = read('public', 'robots.txt');
const sitemap = read('public', 'sitemap.xml');
const landing = read('app', 'index.web.js');

const meta = (attr, name) => {
  const match = html.match(new RegExp(`<meta[^>]*${attr}="${name}"[^>]*content="([^"]*)"`, 'i'));
  return match ? match[1] : null;
};
const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
const origin = canonical ? new URL(canonical).origin : null;

test('en-tête : langue, titre, description et URL canonique', () => {
  assert.match(html, /<html lang="fr">/);
  const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
  assert.ok(title.length >= 30 && title.length <= 70, `titre de ${title.length} caractères`);
  const description = meta('name', 'description') || '';
  assert.ok(description.length >= 70 && description.length <= 170, `description de ${description.length} caractères`);
  assert.ok(canonical && canonical.startsWith('https://'), 'canonical absolu en https');
  assert.match(meta('name', 'robots') || '', /index/);
});

test('partage (Open Graph / Twitter) complet, avec une image qui existe et reste légère', () => {
  for (const property of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']) {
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
  const raw = (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1];
  const data = JSON.parse(raw);
  const types = data['@graph'].map((node) => node['@type']);
  assert.deepEqual(types.sort(), ['Organization', 'WebSite']);
  const org = data['@graph'].find((node) => node['@type'] === 'Organization');
  assert.ok(org.logo.startsWith(origin) && exists('public', org.logo.slice(origin.length + 1)), 'logo présent');
  // Aucune affirmation locale ou d'avis non vérifiable dans les données structurées.
  assert.doesNotMatch(raw, /aggregateRating|review|streetAddress|telephone|areaServed/i);
});

test('contenu de secours sans JavaScript : titre, texte et liens d\'exploration', () => {
  const noscript = (html.match(/<noscript>([\s\S]*?)<\/noscript>/) || [])[1] || '';
  assert.match(noscript, /<h1>/);
  assert.match(noscript, /href="\/explore"/);
  assert.match(noscript, /href="\/partner-apply"/);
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
  assert.ok(urls.length >= 4);
  assert.equal(new Set(urls).size, urls.length, 'adresses en double');
  for (const url of urls) {
    assert.ok(url.startsWith(`${origin}/`), `${url} hors du domaine canonique`);
    assert.doesNotMatch(url, /\/(admin|auth|account|profile|cart|checkout|payment|order|livraison)(\/|$)/);
  }
  assert.ok(urls.includes(`${origin}/`));
});

test('page d\'accueil : un seul titre de niveau 1, des sous-titres, FAQ structurée, vrais liens dans le pied de page', () => {
  assert.equal((landing.match(/aria-level=\{1\}/g) || []).length, 1);
  assert.ok((landing.match(/aria-level=\{2\}/g) || []).length >= 4);
  assert.match(landing, /'@type': 'FAQPage'/);
  assert.match(landing, /<Link href=/);
  assert.match(landing, /tl\('landing\.stickyCta'\)/);
  // Une page en français : les nouveaux textes restent en français (pas de mélange de langues).
  assert.match(landing, /t\(key, \{ lng: 'fr' \}\)/);
  assert.doesNotMatch(landing, /\{t\('landing\./);
  // La vidéo est sous l'ombrage du texte (le texte reste lisible) et au-dessus de l'image de secours.
  // La vidéo recouvre l'image de secours et son panneau décoratif (sinon un rectangle vert se dessine sur la vidéo) ;
  // c'est son propre voile qui garde le texte lisible.
  assert.ok(landing.indexOf('<HeroVideo compact={compact} />') > landing.indexOf('styles.heroShade'));
  assert.ok(landing.indexOf('<HeroVideo compact={compact} />') < landing.indexOf('styles.heroCopy'));
});

test('transitions : apparition douce limitée à opacity/transform et désactivée si « réduire les animations »', () => {
  const reveal = read('components', 'Reveal.web.js');
  assert.match(reveal, /useReduceMotion/);
  assert.match(reveal, /transitionProperty: 'opacity, transform'/);
  assert.match(reveal, /IntersectionObserver/);
});

test('vidéo d\'accueil : budget de poids, fichiers présents, repli sans vidéo, respect des préférences', () => {
  const { HERO_VIDEO, shouldPlayHeroVideo } = require('../constants/heroVideo');
  assert.ok(Array.isArray(HERO_VIDEO.sources));
  if (HERO_VIDEO.sources.length) {
    assert.deepEqual(HERO_VIDEO.sources.map((s) => s.type), ['video/webm', 'video/mp4'], 'WebM d\'abord, MP4 en secours');
    assert.ok(HERO_VIDEO.poster, 'image d\'attente obligatoire avec une vidéo');
  }
  let total = 0;
  for (const source of HERO_VIDEO.sources) {
    assert.match(source.type, /^video\/(mp4|webm)$/);
    assert.ok(source.src.startsWith('/media/'), 'vidéo servie depuis public/media');
    assert.ok(exists('public', source.src), `${source.src} introuvable dans public/`);
    total += fs.statSync(path.join(root, 'public', source.src)).size;
  }
  assert.ok(total <= 6 * 1024 * 1024, `vidéos de ${(total / 1048576).toFixed(1)} Mo : budget de 6 Mo dépassé`);
  if (HERO_VIDEO.poster) assert.ok(exists('public', HERO_VIDEO.poster), 'image d\'attente introuvable');
  if (HERO_VIDEO.hasAudio) assert.ok(HERO_VIDEO.sources.length > 0, 'bouton « son » sans vidéo');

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
  assert.match(component, /!compact/); // pas de vidéo sur téléphone (plan 16:9 recadré, données mobiles)
  assert.match(component, /objectPosition/); // cadrage qui garde les visages
});

test('textes de la page : toutes les clés « landing » existent dans les six langues', () => {
  const used = new Set([...landing.matchAll(/tl\('landing\.([A-Za-z0-9]+)'\)/g)].map((m) => m[1]));
  for (const n of [1, 2, 3]) { used.add(`step${n}Title`); used.add(`step${n}Text`); }
  for (const n of [1, 2, 3, 4, 5]) { used.add(`faq${n}Q`); used.add(`faq${n}A`); }
  used.add('soundOn'); used.add('soundOff');
  assert.ok(used.size >= 20);
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'zh']) {
    const block = JSON.parse(read('i18n', 'locales', `${lang}.json`)).landing || {};
    for (const key of used) assert.ok(typeof block[key] === 'string' && block[key].length > 1, `${lang}.landing.${key} manquant`);
  }
});
