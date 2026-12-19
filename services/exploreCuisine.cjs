'use strict';

const normalizeCuisine = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const countries = {
  ivoirienne: ["cote d ivoire", "ivory coast", "ivoirien", "ivoiriens", "ivoirienne", "ivoiriennes", "ivorian", "ivorians"],
  senegalaise: ["senegal", "senegalais", "senegalaise", "senegalaises", "senegalese"],
  congolaise: ["congo", "congolais", "congolaise", "congolaises", "congolese", "rdc"],
  malienne: ["mali", "malien", "maliens", "malienne", "maliennes", "malian", "malians"],
  camerounaise: ["cameroun", "cameroon", "camerounais", "camerounaise", "camerounaises", "cameroonian"],
  marocaine: ["maroc", "morocco", "marocain", "marocains", "marocaine", "marocaines", "moroccan"],
  algerienne: ["algerie", "algeria", "algerien", "algeriens", "algerienne", "algeriennes", "algerian"],
  tunisienne: ["tunisie", "tunisia", "tunisien", "tunisiens", "tunisienne", "tunisiennes", "tunisian"],
  nigeriane: ["nigeria", "nigerian", "nigerians", "nigeriane", "nigerianes"],
  ghaneenne: ["ghana", "ghaneen", "ghaneens", "ghaneenne", "ghaneennes", "ghanaian"],
  ethiopienne: ["ethiopie", "ethiopia", "ethiopien", "ethiopiens", "ethiopienne", "ethiopiennes", "ethiopian"],
  "sud africaine": ["afrique du sud", "south africa", "south african", "sud africain", "sud africains", "sud africaine", "sud africaines"],
};

const isCountryCuisineFilter = (filter) => Object.hasOwn(countries, normalizeCuisine(filter));
const matches = (filter, fields) => {
  const terms = countries[normalizeCuisine(filter)];
  if (!Array.isArray(terms)) return false;
  return fields.some((field) => {
    const value = ` ${normalizeCuisine(field)} `;
    return terms.some((term) => value.includes(` ${term} `));
  });
};

const categoriesOf = (place) => Array.isArray(place?.categories) ? place.categories : [];
const restaurantCuisineFields = (place) => [place?.cuisine, ...categoriesOf(place), place?.category];

function matchesRestaurantCuisineCountry(filter, place) {
  return matches(filter, [...restaurantCuisineFields(place), place?.description]);
}

function matchesDishCuisineCountry(filter, dish, restaurant, restaurantRef) {
  const cuisine = [dish?.cuisine];
  const explicitCuisine = normalizeCuisine(dish?.cuisine);
  if (explicitCuisine && !['africaine', 'africa', 'african', 'cuisine africaine'].includes(explicitCuisine)) {
    return matches(filter, cuisine);
  }

  const dishFields = [dish?.name, dish?.description, dish?.category];
  if (Object.keys(countries).some((key) => matches(key, dishFields))) {
    return matches(filter, dishFields);
  }

  // A mixed restaurant's description is not evidence that each dish belongs
  // to every country it mentions. Only inherit an explicitly specific cuisine.
  const fields = [...restaurantCuisineFields(restaurant), ...restaurantCuisineFields(restaurantRef)];
  const matched = Object.keys(countries).filter((key) => matches(key, fields));
  return matched.length === 1 && matched[0] === normalizeCuisine(filter);
}

module.exports = { isCountryCuisineFilter, matchesRestaurantCuisineCountry, matchesDishCuisineCountry };
