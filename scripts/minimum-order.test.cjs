const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getMinimumOrderShortfall } = require('../services/minimumOrder');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

test('minimum non atteint : calcule ce qu\'il manque (7 € sur 10 € → 3 €)', () => {
  const error = { data: { code: 'MINIMUM_ORDER_NOT_MET', subtotal: 7, minimumOrderAmount: 10 } };
  assert.deepEqual(getMinimumOrderShortfall(error), { minimum: 10, subtotal: 7, missing: 3 });
});

test('arrondi au centime, sans erreur de virgule flottante', () => {
  const error = { data: { code: 'MINIMUM_ORDER_NOT_MET', subtotal: 9.7, minimumOrderAmount: 10 } };
  assert.equal(getMinimumOrderShortfall(error).missing, 0.3);
});

test('autres erreurs ou données incohérentes : pas de message de minimum', () => {
  assert.equal(getMinimumOrderShortfall(null), null);
  assert.equal(getMinimumOrderShortfall(new Error('x')), null);
  assert.equal(getMinimumOrderShortfall({ data: { code: 'RESTAURANT_CLOSED' } }), null);
  assert.equal(getMinimumOrderShortfall({ data: { code: 'MINIMUM_ORDER_NOT_MET', minimumOrderAmount: 0 } }), null);
  assert.equal(getMinimumOrderShortfall({ data: { code: 'MINIMUM_ORDER_NOT_MET', subtotal: 12, minimumOrderAmount: 10 } }), null);
});

test('sous-total absent : on considère 0 et on affiche le minimum complet', () => {
  const error = { data: { code: 'MINIMUM_ORDER_NOT_MET', minimumOrderAmount: 10 } };
  assert.deepEqual(getMinimumOrderShortfall(error), { minimum: 10, subtotal: 0, missing: 10 });
});

test('l\'écran de paiement utilise le message de minimum et ne bloque plus sur « Calcul… »', () => {
  const source = read('app', 'checkout.js');
  assert.match(source, /getMinimumOrderShortfall\(error\)/);
  assert.match(source, /checkout\.minimumOrderMissing/);
  // Le minimum n'est pas une erreur de devis : pas de bouton « Réessayer » dans ce cas.
  assert.match(source, /if \(shortfall\) \{\s*setMinimumShortfall\(shortfall\);\s*return;\s*\}/);
});

test('le texte du minimum existe dans toutes les langues avec ses deux variables', () => {
  for (const lang of ['fr', 'en', 'de', 'es', 'it', 'zh']) {
    const text = JSON.parse(read('i18n', 'locales', `${lang}.json`)).checkout.minimumOrderMissing;
    assert.ok(text, `${lang}: minimumOrderMissing manquant`);
    assert.match(text, /\{\{missing\}\}/, `${lang}: {{missing}} manquant`);
    assert.match(text, /\{\{minimum\}\}/, `${lang}: {{minimum}} manquant`);
  }
});
