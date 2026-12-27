'use strict';

// Unicode NFD decomposes accents but not the Latin ligatures œ and æ.
// Apply the same fold to both query and searchable fields.
const foldSearchLigatures = (text) => text
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae');

const foldSearchApostrophes = (value) => value.replace(/[\u2018\u2019\u02BC]/g, "'");

const normalizeCatalogSearch = (value) => foldSearchApostrophes(foldSearchLigatures(
  String(value ?? '').trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
));

module.exports = { foldSearchLigatures, foldSearchApostrophes, normalizeCatalogSearch };
