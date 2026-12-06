const normalize = (value) => String(value ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function coordinates(place) {
  const lat = place?.latitude ?? place?.location?.latitude;
  const lng = place?.longitude ?? place?.location?.longitude;
  if ([lat, lng].some((value) => value == null || String(value).trim() === '')) return null;
  const point = [Number(lat), Number(lng)];
  return point.every(Number.isFinite) && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180 ? point : null;
}

function sameAddressOrPosition(partner, place) {
  const city = normalize(partner.city);
  const otherCity = normalize(place.city);
  if (city && otherCity && city !== otherCity) return false;

  const street = (address) => normalize(address).replace(/^adresse non disponible$/, '');
  const partnerStreet = street(partner.address);
  const publicStreet = street(place.address);
  // Deux adresses renseignées et différentes peuvent être deux succursales.
  if (partnerStreet && publicStreet && partnerStreet !== publicStreet) return false;
  const left = coordinates(partner);
  const right = coordinates(place);
  if (!left || !right) return Boolean(partnerStreet && partnerStreet === publicStreet && city && city === otherCity);
  const rad = Math.PI / 180;
  const h = Math.sin((left[0] - right[0]) * rad / 2) ** 2 +
    Math.cos(left[0] * rad) * Math.cos(right[0] * rad) * Math.sin((left[1] - right[1]) * rad / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h))) < 250;
}

// Les cartes des partenaires conservent toujours leur identifiant, leur adresse et leur menu.
export function mergeNearbyCatalogue(partners, places) {
  const byName = new Map();
  for (const partner of partners) {
    const name = normalize(partner.name);
    if (!name) continue;
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(partner);
  }
  const seen = new Set();
  const directory = places.filter((place) => {
    const id = place.id || place._id || place.osmId;
    if (id) {
      const key = [place.source, place.osmType, id].join('/');
      if (seen.has(key)) return false;
      seen.add(key);
    }
    return !byName.get(normalize(place.name))?.some((partner) => sameAddressOrPosition(partner, place));
  });
  return [...partners, ...directory];
}

export function nearbyMenuItems(partners) {
  return partners.flatMap((partner) => {
    const id = String(partner._id || partner.id || '');
    if (!id) return [];
    const restaurant = {
      _id: id, name: partner.name, cuisine: partner.cuisine,
      address: partner.address, isOpen: partner.isOpen, currency: partner.currency,
    };
    const menus = [partner.menu, partner.menus].find((items) =>
      Array.isArray(items) && items.some((item) => item && typeof item === 'object' && item.name)
    );
    if (!menus) return [];
    return menus.filter((item) => {
      if (!item || typeof item !== 'object' || !item.name) return false;
      const owner = item.restaurant?._id ?? item.restaurant?.id ?? item.restaurantId ?? item.restaurant;
      return !owner || String(owner) === id;
    }).map((item) => ({ ...item, restaurant, restaurantId: id }));
  });
}
