const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const homepage = fs.readFileSync(path.join(__dirname, '..', 'app', 'index.web.js'), 'utf8');

test('accueil : les restaurants sont accessibles sans promesse de commande', () => {
  assert.match(homepage, /accessibilityLabel="Voir les restaurants"/);
  assert.match(homepage, /onPress=\{\(\) => openExplorer\('Africaine'\)\}/);
  assert.doesNotMatch(homepage, /pour commander|landing\.trustSecure|landing\.stepsTitle|stickyCta/);
});

test('accueil : candidature et informations légales accessibles', () => {
  assert.match(homepage, /Déposer ma candidature/);
  for (const href of ['/partner-apply', '/legal/privacy', '/legal/terms']) {
    assert.ok(homepage.includes('<Link href="' + href + '"'));
  }
});

test('accueil : la FAQ n’annonce pas de service de paiement non activé', () => {
  assert.match(homepage, /\[4, 5\]\.map/);
  assert.match(homepage, /\[openFaq, setOpenFaq\] = useState\(-1\)/);
  assert.doesNotMatch(homepage, /explore\.partnerBadge/);
});
