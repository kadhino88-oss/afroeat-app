'use strict';

// Unicode NFD decomposes accents but not the Latin ligatures œ and æ.
// Apply the same fold to both query and searchable fields.
const foldSearchLigatures = (text) => text
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae');

const normalizeCatalogSearch = (value) => foldSearchLigatures(
  String(value ?? '').trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
);

module.exports = { foldSearchLigatures, normalizeCatalogSearch };
