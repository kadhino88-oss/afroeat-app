'use strict';

// Pure helper (no React Native imports) shared by the checkout screen and node tests.
// The server refuses a quote below the restaurant minimum with code MINIMUM_ORDER_NOT_MET
// (409) and returns { subtotal, minimumOrderAmount }. The app turns it into a clear
// "add X more" hint instead of a generic quote error.

const roundMoney = (value) => Math.round(value * 100) / 100;

const getMinimumOrderShortfall = (error) => {
  const data = error && error.data;
  if (!data || data.code !== 'MINIMUM_ORDER_NOT_MET') return null;

  const minimum = Number(data.minimumOrderAmount);
  if (!Number.isFinite(minimum) || minimum <= 0) return null;

  const rawSubtotal = Number(data.subtotal);
  const subtotal = Number.isFinite(rawSubtotal) ? Math.max(0, rawSubtotal) : 0;
  const missing = roundMoney(minimum - subtotal);
  if (missing <= 0) return null;

  return { minimum, subtotal, missing };
};

module.exports = { getMinimumOrderShortfall };
