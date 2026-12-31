'use strict';

// Après l'export web statique : copie chaque gabarit de route dynamique `[param].html` vers un nom sans crochets (`__param.html`).
// Les réécritures de vercel.json visent ces copies : sur Vercel, une destination contenant des crochets ne correspond pas au fichier
// (les crochets y sont des caractères spéciaux), ce qui renvoyait 404 sur /restaurant/<id>, /order/<id>, etc.
// L'application lit l'identifiant dans l'URL du navigateur ; le fichier ne sert que de coquille HTML, son nom importe peu.
const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE = /^\[([A-Za-z0-9_]+)\]\.html$/;

const prepareDist = (dir) => {
  const copies = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      copies.push(...prepareDist(full));
      continue;
    }
    const match = TEMPLATE.exec(entry.name);
    if (!match) continue;
    const target = path.join(dir, `__${match[1]}.html`);
    fs.copyFileSync(full, target);
    copies.push(target);
  }
  return copies;
};

// Vercel ignores paths containing node_modules even when Metro exports a static asset there.
// Keep bundle URLs stable; mirror the exact exported assets under a static-safe prefix.
// The rewrite in vercel.json maps old paths without exposing the install tree or changing API access.
const WEB_FONTS = Object.freeze({
  'ionicons.ttf': '@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf',
  'fraunces-600.ttf': '@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf',
  'fraunces-700.ttf': '@expo-google-fonts/fraunces/700Bold/Fraunces_700Bold.ttf',
});
const prepareWebAssets = (dist) => {
  const from = path.join(dist, 'assets', 'node_modules');
  const target = path.join(dist, 'assets', 'vendor');
  if (fs.existsSync(from)) fs.cpSync(from, target, { recursive: true });
  const fonts = path.join(dist, 'fonts');
  fs.mkdirSync(fonts, { recursive: true });
  for (const [name, pkg] of Object.entries(WEB_FONTS)) {
    fs.copyFileSync(require.resolve(pkg), path.join(fonts, name));
  }
};

// A test or preview export must never be discoverable as the actual marketplace.
const applyPreviewNoIndex = (dist, env = process.env) => {
  if (env.EXPO_PUBLIC_APP_ENV !== 'preview') return 0;
  let count = 0;
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { visit(file); continue; }
      if (!entry.name.endsWith('.html')) continue;
      const original = fs.readFileSync(file, 'utf8');
      const robots = /<meta\b[^>]*\bname=["']robots["'][^>]*>/gi;
      const tag = '<meta name="robots" content="noindex, nofollow"/>';
      const cleaned = original.replace(robots,'');
      const updated = cleaned.replace(/<\/head>/i, tag + '</head>');
      if (updated === cleaned) throw new Error('HTML preview sans en-tête : '+entry.name);
      fs.writeFileSync(file, updated);
      count++;
    }
  };
  visit(dist);
  fs.writeFileSync(path.join(dist,'robots.txt'),'User-agent: *\nDisallow: /\n');
  fs.rmSync(path.join(dist,'sitemap.xml'), {force:true});
  return count;
};

if (require.main === module) {
  const dist = path.resolve(process.argv[2] || 'dist');
  if (!fs.existsSync(dist)) {
    console.error(`Dossier introuvable : ${dist}`);
    process.exit(1);
  }
  const copies = prepareDist(dist);
  prepareWebAssets(dist);
  applyPreviewNoIndex(dist);
  console.log(`${copies.length} gabarit(s) de route dynamique copié(s) sans crochets.`);
}

module.exports = { prepareDist, prepareWebAssets, applyPreviewNoIndex, WEB_FONTS, TEMPLATE };
