'use strict';
function isConnectUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 4096 || /[\s\\\u0000-\u001f\u007f]/.test(value)) return false;
  // Stripe Connect hosted onboarding and Express Dashboard live here only.
  return /^https:\/\/connect\.stripe\.com\/[^?#]/.test(value);
}
async function openConnectUrl(url, {web,navigate,openBrowser}) {
  if (!isConnectUrl(url)) throw new Error('Invalid payout destination');
  if (web) return navigate(url); // same tab: avoids asynchronous popup blockers
  return openBrowser(url); // native system browser, never a custom card form
}
module.exports={isConnectUrl,openConnectUrl};
