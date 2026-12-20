// Confirmed aliases are exact record pairs, never global name overrides.
// O’Saveurs: 5 avenue Pasteur and 14 B rue du Commerce describe the same
// Annemasse location in Galerie Commerce Pasteur.
const VERIFIED_DIRECTORY_ALIASES = new Map([
  ['osm-curated-o-saveurs-d-afrique-annemasse', '6afd85d73dfb3ecddcef3bf8'],
]);

const idOf = (item) => String(item?._id || item?.id || '').trim();
const normalize = (value) => String(value ?? '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();
const nameKey = (item) => normalize(item?.name).replace(/ /g, '');
const addressKey = (item) => {
  const address = normalize(item?.address);
  // A city or a placeholder alone is not evidence that two stores coincide.
  return address && address !== normalize(item?.city) && address !== 'adresse non disponible'
    ? address
    : '';
};

function hasSameNameAndAddress(first, second) {
  const name = nameKey(first);
  const address = addressKey(first);
  if (!name || !address || name !== nameKey(second) || address !== addressKey(second)) return false;
  const firstCity = normalize(first?.city);
  const secondCity = normalize(second?.city);
  const firstCountry = normalize(first?.country);
  const secondCountry = normalize(second?.country);
  return (!firstCity || !secondCity || firstCity === secondCity) &&
    (!firstCountry || !secondCountry || firstCountry === secondCountry);
}

function isPartnerAlias(partner, place) {
  const knownPartnerId = VERIFIED_DIRECTORY_ALIASES.get(idOf(place));
  return (knownPartnerId !== undefined && knownPartnerId === idOf(partner)) ||
    hasSameNameAndAddress(partner, place);
}

export function uniqueDirectoryPlaces(places) {
  const seenIds = new Set();
  return places.filter((place) => {
    const id = idOf(place);
    if (!id || seenIds.has(id)) return false;
    seenIds.add(id);
    return true;
  });
}

export function mergeCatalogPlaces(partners, directory) {
  const partnerCards = uniqueDirectoryPlaces(partners);
  const partnerIds = new Set(partnerCards.map(idOf));
  const distinctDirectory = uniqueDirectoryPlaces(directory).filter((place) =>
    !partnerIds.has(idOf(place)) &&
    !partnerCards.some((partner) => isPartnerAlias(partner, place))
  );
  return [...partnerCards, ...distinctDirectory];
}
