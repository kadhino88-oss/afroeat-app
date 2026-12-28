// The public endpoint is the source of truth. Missing or malformed data never
// enables an ordering action; restaurant.isOpen means only open on the premises.
const TEST_API = 'https://afroeat-api-test.vercel.app/api';
const TEST_WEB_ORIGIN = 'https://afroeat-app-test.vercel.app';

const currentBuild = () => ({
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
  apiUrl: process.env.EXPO_PUBLIC_API_URL,
  origin: typeof location !== 'undefined' ? location.origin : undefined,
});

export function isTestCommerceBuild(config = currentBuild()) {
  return config.appEnv === 'preview' && config.apiUrl === TEST_API;
}

export function readMarketplaceCommerceStatus(payload, config = currentBuild()) {
  if (isTestCommerceBuild(config)) {
    // On web, only the exact dedicated test origin can enable sandbox ordering.
    // Native preview builds have no web origin; their API/build are still pinned.
    if (config.origin && config.origin !== TEST_WEB_ORIGIN) return 'unavailable';
    if (payload?.marketplaceCommerceEnabled === false && payload?.marketplaceTestCommerceEnabled === true) return 'open';
    if (payload?.marketplaceCommerceEnabled === false && payload?.marketplaceTestCommerceEnabled === false) return 'not-yet';
    return 'unavailable';
  }
  if (payload?.marketplaceCommerceEnabled === true) return 'open';
  if (payload?.marketplaceCommerceEnabled === false) return 'not-yet';
  return 'unavailable';
}

export function restaurantCommerceStatusEndpoint(base, restaurantId) {
  const id = String(restaurantId ?? '').trim();
  return /^[a-f0-9]{24}$/i.test(id) ? base + '?restaurantId=' + encodeURIComponent(id) : null;
}
export function canOrderAtRestaurant(status, restaurant) {
  return status === 'open' && restaurant?.isOpen === true && restaurant?.onlineOrderingEligible === true;
}

// A draft cart is local planning only: no order, reservation, price guarantee
// or eligibility to transact. Require an active real restaurant and a server
// catalog item with its original identity, relationship and availability.
export function canPrepareRestaurantCart(restaurant, item) {
  const isId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
  const restaurantId = restaurant?._id;
  const itemId = item?._id;
  const ownerId = item?.restaurantId ?? item?.restaurant?._id ?? item?.restaurant?.id ?? item?.restaurant;
  return isId(restaurantId) && restaurant.isActive === true && restaurant.businessType === 'restaurant' &&
    restaurant.isDemo !== true && restaurant.isDemoMenu !== true && restaurant.isPublicListing !== true &&
    isId(itemId) && isId(ownerId) && ownerId.toLowerCase() === restaurantId.toLowerCase() &&
    item.available === true && Number.isFinite(item.price) && item.price > 0 &&
    item.isDemo !== true && item.isDemoMenu !== true;
}
