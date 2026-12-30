const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('les pages légales publiques existent et ne demandent pas de connexion', () => {
  for (const file of ['app/legal/privacy.js', 'app/legal/terms.js', 'app/legal/support.js']) {
    const src = read(file);
    assert.match(src, /LegalPage/);
    assert.doesNotMatch(src, /useAuth|Redirect/);
  }
});

test('la page de confidentialité mentionne suppression de compte, Stripe et nLPD', () => {
  const src = read('app/legal/privacy.js');
  assert.match(src, /Stripe/);
  assert.match(src, /nLPD/);
  assert.match(src, /suppression du compte/i);
});

test("la page d'accueil web renvoie vers les pages légales", () => {
  const src = read('app/index.web.js');
  assert.match(src, /\/legal\/privacy/);
  assert.match(src, /\/legal\/terms/);
  assert.match(src, /\/legal\/support/);
});

test('eas.json définit appVersionSource', () => {
  assert.strictEqual(JSON.parse(read('eas.json')).cli.appVersionSource, 'remote');
});

test("le paiement web de commande envoie l'origine du site comme adresse de retour", () => {
  const src = read('services/stripeService.web.js');
  assert.match(src, /platform: 'web', returnUrl: window\.location\.origin/);
});


test('assistance publique sans formulaire, contact public et tickets privés', () => {
  const support = read('app/legal/support.js');
  const legalPage = read('components/LegalPage.js');
  const docs = read('docs/FICHES_MAGASINS.md');
  const profileLayout = read('app/profile/_layout.js');
  assert.match(support, /bkentreprise88@gmail\.com/);
  assert.match(support, /sans compte/);
  assert.match(support, /Ne transmets jamais ton mot de passe/);
  assert.doesNotMatch(support, /apiClient|supportService|createSupportTicket|TextInput|useAuth|Redirect/);
  assert.match(legalPage, /href="\/legal\/support"/);
  assert.match(support, /showSupportLink=\{false\}/);
  assert.match(docs, /\| Assistance \| https:\/\/afroeat-app\.vercel\.app\/legal\/support \|/);
  // Anonymous profiles must redirect before rendering private routes. The only
  // alternate destination is fixed client login for a hosted card return.
  assert.match(profileLayout, /if \(!isAuthenticated\) \{\s*return <Redirect href=\{webCardReturn\s*\? \{ pathname: '\/auth\/login', params: \{ role: 'client', intent: 'saved-card-return', cardSetup: webCardReturn \} \}\s*:\s*'\/auth\/role'\} \/>/);
  assert.match(profileLayout, /Platform\.OS === 'web' && pathname === '\/profile\/payment' &&\s*\['success', 'cancel'\]\.includes\(params\?\.cardSetup\) \? params.cardSetup : null/);
  assert.ok(profileLayout.indexOf('if (!isAuthenticated)') < profileLayout.indexOf('<Stack'));
  assert.match(profileLayout, /roleWorkspace\.accountRedirect\(auth,\s*\{guestAllowed:false\}\)/);
});
