const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const homepage = fs.readFileSync(path.join(__dirname, '..', 'app', 'index.web.js'), 'utf8');

test('accueil web : un accès direct permet de découvrir les restaurants pour commander', () => {
  assert.match(homepage, /Voir les restaurants pour commander/);
  assert.match(homepage, /onPress=\{\(\) => openExplorer\('Africaine', '', true\)\}/);
  assert.match(homepage, /if \(partnersOnly\) params\.partners = '1'/);
  assert.match(homepage, /La commande en ligne est proposée uniquement par les partenaires/);
});

test('accueil web : inscription partenaire via la candidature existante', () => {
  assert.match(homepage, /Vous êtes commerçant \? Rejoignez-nous/);
  assert.match(homepage, /Déposer ma candidature/);
  assert.match(homepage, /<Pressable style=\{styles\.partnerBannerButton\} onPress=\{\(\) => router\.push\('\/partner-apply'\)\}/);
  // Lien réel (<a href>) vers la candidature : visible des moteurs de recherche, pas seulement un bouton.
  assert.match(homepage, /<Link href="\/partner-apply" style=\{styles\.footerLink\}>Devenir partenaire<\/Link>/);
});

test('accueil web : annuaire public distinct des établissements commandables', () => {
  assert.match(homepage, /landing\.nearbyDescription/);
  assert.match(homepage, /if \(place\.source === 'afroeat-partner'\)[\s\S]*?pathname: '\/restaurant\/\[id\]'/);
  assert.match(homepage, /pathname: '\/place\/\[id\]'/);
  assert.match(homepage, /Commandez chez les restaurants partenaires/);
});
