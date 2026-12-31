// Status from authenticated cards endpoint, never inferred from a query string or generic error.
export const getCardSetupStatus = (result) => {
  if (result?.success === false || !Array.isArray(result?.cards)) return 'unavailable';
  if (result.cardSetupStatus === 'relink_required') return 'relink_required';
  if (result.cardSetupStatus != null) return 'unavailable';
  return 'available';
};
export const canAddSavedCard = status => status === 'available' || status === 'relink_required';
export const getCardSetupErrorKind = error => {
  const code = error?.code || error?.data?.code;
  if (code === 'CARD_CUSTOMER_RELINK_REQUIRED') return 'relink_required';
  if (['CARD_CUSTOMER_UNVERIFIED','CARD_SETUP_UNAVAILABLE','STRIPE_NOT_CONFIGURED'].includes(code) || [409,503].includes(error?.status)) return 'unavailable';
  return 'other';
};
