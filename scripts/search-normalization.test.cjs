'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeCatalogSearch } = require('../services/searchNormalization.cjs');

test('normalisation catalogue : ligatures, casse et accents sans perdre les autres caractères', () => {
  assert.equal(normalizeCatalogSearch('  BŒUF braisé  '), 'boeuf braise');
  assert.equal(normalizeCatalogSearch('Cæsar'), normalizeCatalogSearch('CAESAR'));
  assert.equal(normalizeCatalogSearch('MAFÉ poulet'), 'mafe poulet');
  assert.equal(normalizeCatalogSearch('épicerie-salon'), 'epicerie-salon');
  assert.equal(normalizeCatalogSearch('烤鱼'), '烤鱼');
  assert.equal(normalizeCatalogSearch(null), '');
  assert.notEqual(normalizeCatalogSearch('poulet'), normalizeCatalogSearch('bœuf'));
});

test('Accueil et Explorer utilisent la même normalisation sur le texte recherché', () => {
  for (const name of ['index.js', 'explore.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', name), 'utf8');
    assert.match(source, /import searchNormalization from '..\/..\/services\/searchNormalization\.cjs'/);
    assert.match(source, /const normalizeSearch = searchNormalization\.normalizeCatalogSearch;/);
  }
});

test('la recherche annuaire reconnaît les ligatures et garde les exclusions', async () => {
  const { matchesAfricanPlaceSearch } = await import('../services/placeSearch.js');
  const place = { name: 'Chez Bœuf', description: 'Cuisine africaine, salade cæsar' };
  assert.equal(matchesAfricanPlaceSearch(place, 'boeuf'), true);
  assert.equal(matchesAfricanPlaceSearch(place, 'caesar africaine'), true);
  assert.equal(matchesAfricanPlaceSearch({name:'Chez Boeuf'}, 'bœuf'), true);
  assert.equal(matchesAfricanPlaceSearch(place, 'boeuf pizza'), false);
  assert.equal(matchesAfricanPlaceSearch(place, 'poulet'), false);
});

test('recherche annuaire : apostrophes typographiques et écriture compacte', async () => {
  const { matchesAfricanPlaceSearch } = await import('../services/placeSearch.js');
  const place = { name: "O'saveurs d'Afrique", cuisine: 'Cuisine ivoirienne', description: 'Bœuf braisé, cæsar', category: 'restaurant' };
  for (const query of ["O’Saveurs", "O'Saveurs", 'O Saveurs', 'osaveurs', 'OʼSaveurs', 'O‘Saveurs', 'saveurs', 'O Saveurs d Afrique', 'BOEUF', 'CAESAR ivoirienne']) {
    assert.equal(matchesAfricanPlaceSearch(place, query), true, query);
  }
  for (const query of ['boeuf pizza', 'poulet', 'MALIBU']) {
    assert.equal(matchesAfricanPlaceSearch(place, query), false, query);
  }
  assert.equal(normalizeCatalogSearch('Afrique de l’est'), "afrique de l'est");
  assert.equal(normalizeCatalogSearch('D’IVOIRE'), "d'ivoire");
});
