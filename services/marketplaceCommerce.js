// The public endpoint is the source of truth. Missing or malformed data never
// enables an ordering action; restaurant.isOpen means only open on the premises.
export function readMarketplaceCommerceStatus(payload) {
  if (payload?.marketplaceCommerceEnabled === true) return 'open';
  if (payload?.marketplaceCommerceEnabled === false) return 'not-yet';
  return 'unavailable';
}

export function canOrderAtRestaurant(status, restaurant) {
  return status === 'open' && restaurant?.isOpen === true;
}
