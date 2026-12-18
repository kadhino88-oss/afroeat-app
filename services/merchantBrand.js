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

export function restaurantLogo(restaurant, apiBaseUrl) {
  const logo = normalizeMerchantLogo(restaurant?.logo);
  if (logo) return logo;
  // The existing owner profile saves its square logo upload as "image". Only
  // trust an upload from this app's configured API, never an imported Google
  // photo/website image or a cover reused as a legacy card image.
  const image = normalizeMerchantLogo(restaurant?.image);
  const pictures = ['coverImage', 'cover', 'banner', 'heroImage'].map((key) => normalizeMerchantLogo(restaurant?.[key]));
  if (!image || pictures.includes(image)) return '';
  try {
    const uploaded = new URL(image);
    const api = new URL(apiBaseUrl);
    return uploaded.origin === api.origin && /^\/api\/images\/[a-f0-9]{24}$/i.test(uploaded.pathname) &&
      !uploaded.search && !uploaded.hash ? image : '';
  } catch {
    return '';
  }
}

export function merchantInitials(name) {
  const words = typeof name === 'string' ? name.normalize('NFC').match(/[\p{L}\p{N}]+/gu) || [] : [];
  const letters = words.length > 1
    ? words.slice(0, 2).map((word) => Array.from(word)[0])
    : Array.from(words[0] || '').slice(0, 2);
  return Array.from(letters.join('').toUpperCase()).slice(0, 2).join('') || '—';
}
