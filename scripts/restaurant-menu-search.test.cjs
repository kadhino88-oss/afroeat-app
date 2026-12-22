const test = require('node:test');
const assert = require('node:assert/strict');
const { createMenuMatcher } = require('../services/menuSearch.cjs');

const menu = [
  { name: 'Mafé poulet', description: 'Poulet, sauce à la pâte d’arachide.', category: 'Plats de résistance' },
  { name: 'Mafé poisson', description: 'Poisson, sauce à la pâte d’arachide.' },
  { name: 'Tchèp rouge poisson', description: 'Riz au poisson façon tiéboudienne rouge.' },
];
const find = (q) => menu.filter(createMenuMatcher(q)).map(({ name }) => name);

test('conserve la recherche avec accents et accepte la saisie inversée', () => {
  assert.deepEqual(find('mafé poulet'), ['Mafé poulet']);
  assert.deepEqual(find('  POULET mafe  '), ['Mafé poulet']);
  assert.deepEqual(find('rouge tchep poisson'), ['Tchèp rouge poisson']);
});

test('cherche dans le nom et la description sans exiger une phrase exacte', () => {
  assert.deepEqual(find('mafe arachide'), ['Mafé poulet', 'Mafé poisson']);
  assert.deepEqual(find("poulet d'arachide"), ['Mafé poulet']);
  assert.deepEqual(find('poulet sauce-a-la-pate'), ['Mafé poulet']);
});

test('garde la liste complète sans terme et exclut les recherches sans résultat', () => {
  assert.deepEqual(find('   '), menu.map(({ name }) => name));
  assert.deepEqual(find('mafé pizza'), []);
  assert.equal(createMenuMatcher('poisson')({}), false);
  assert.equal(createMenuMatcher('鱼')({ name: '烤鱼' }), true);
});

test('les ligatures latines sont insensibles à la saisie dans les deux sens', () => {
  assert.equal(createMenuMatcher('boeuf')({ name: 'Bœuf braisé' }), true);
  assert.equal(createMenuMatcher('BŒUF')({ name: 'Boeuf braisé' }), true);
  assert.equal(createMenuMatcher('caesar')({ name: 'Salade cæsar' }), true);
  assert.equal(createMenuMatcher('CÆSAR')({ name: 'Salade caesar' }), true);
  assert.equal(createMenuMatcher('boeuf pizza')({ name: 'Bœuf braisé' }), false);
  assert.equal(createMenuMatcher('boeuf')({ name: 'Poulet' }), false);
});
