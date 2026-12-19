// Merchant branding is not a dish image, a cover, or the AfroEat app icon.
export function normalizeMerchantLogo(value) {
  if (typeof value !== 'string') return '';
  const uri = value.trim();
  if (!uri || uri.length > 1200 || /[\u0000-\u0020\u007f\\]/u.test(uri)) return '';
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' && parsed.hostname && !parsed.username && !parsed.password ? uri : '';
  } catch {
    return '';
  }
}

// Official logo from the merchant’s own site; the old AfroEat upload
// referenced by this one record no longer exists. A newly registered logo wins.
const OSAVEURS_ID = '6afd85d73dfb3ecddcef3bf8';
const OSAVEURS_RETIRED_LOGO = 'https://afroeat-api-staging.vercel.app/api/images/6afcbba8e5024185c0bd1ff0';
const curatedRestaurantLogos = new Map([
  [OSAVEURS_ID, 'https://osaveursdafrique.com/assets/logo.webp'],
  // Official mobile artwork; the listed business matches the official address.
  ['6b099882046072242ae86236', 'https://nyalabarka.ch/images/NYALA/logoNYALAmobile.png'],
  // Official square identity from le224.fr; the business matches the published telephone.
  ['6b099881046072242ae8621e', 'https://framerusercontent.com/images/s6n219TjIwTu5Y3PvDhUTnK3RM.png?scale-down-to=512'],
]);

export function restaurantLogo(restaurant) {
  const id = String(restaurant?._id ?? restaurant?.id ?? '');
  const explicit = [restaurant?.logo, restaurant?.logoUrl]
    .map(normalizeMerchantLogo)
    .find((uri) => uri && !(id === OSAVEURS_ID && uri === OSAVEURS_RETIRED_LOGO));
  return explicit || curatedRestaurantLogos.get(id) || '';
}
