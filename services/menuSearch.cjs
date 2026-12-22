'use strict';

const { foldSearchLigatures } = require('./searchNormalization.cjs');

const normalize = (value, locale) => foldSearchLigatures(String(value ?? '')
  .toLocaleLowerCase(locale))
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

function createMenuMatcher(query, locale = 'fr') {
  const terms = normalize(query, locale).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return () => true;
  return (dish) => {
    const fields = [dish?.name, dish?.description, dish?.category, dish?.story]
      .map((value) => normalize(value, locale));
    return terms.every((term) => fields.some((field) => field.includes(term)));
  };
}

module.exports = { createMenuMatcher };
