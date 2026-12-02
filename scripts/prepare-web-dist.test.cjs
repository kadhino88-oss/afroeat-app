const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepareDist } = require('./prepare-web-dist.cjs');

const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));

test('chaque réécriture de route dynamique vise une copie sans crochets, produite par le build', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'afroeat-dist-'));
  try {
    // Dossier d'export simulé : un gabarit [id].html par route dynamique déclarée dans vercel.json.
    for (const rewrite of vercel.rewrites) {
      const dir = path.join(root, path.dirname(rewrite.destination));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, '[id].html'), `<html>${rewrite.source}</html>`);
    }
    prepareDist(root);
    for (const rewrite of vercel.rewrites) {
      // Sur Vercel, les crochets d'une destination ne correspondent pas au fichier : 404 (constaté en production).
      assert.doesNotMatch(rewrite.destination, /[[\]]/, `${rewrite.source} : crochets interdits dans la destination`);
      assert.doesNotMatch(rewrite.destination, /\.html$/, `${rewrite.source} : destination sans extension (cleanUrls)`);
      assert.match(rewrite.source, /^\/[a-z/-]+\/:id$/);
      const copy = path.join(root, `${rewrite.destination}.html`);
      assert.ok(fs.existsSync(copy), `${rewrite.destination}.html non produit par prepare-web-dist`);
      assert.equal(fs.readFileSync(copy, 'utf8'), `<html>${rewrite.source}</html>`, 'la copie est identique au gabarit');
    }
    // Le gabarit d'origine reste en place, et un fichier ordinaire n'est pas copié.
    assert.ok(fs.existsSync(path.join(root, 'restaurant', '[id].html')));
    fs.writeFileSync(path.join(root, 'explore.html'), 'x');
    assert.deepEqual(prepareDist(root).filter((f) => f.endsWith('explore.html')), []);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('le build Vercel prépare les copies avant de copier la page 404', () => {
  const steps = vercel.buildCommand.split('&&').map((s) => s.trim());
  const prepare = steps.findIndex((s) => s.startsWith('node scripts/prepare-web-dist.cjs'));
  const notFound = steps.findIndex((s) => s.includes('404.html'));
  const exportStep = steps.findIndex((s) => s.startsWith('npx expo export'));
  assert.ok(exportStep >= 0 && prepare > exportStep && notFound > prepare);
});
