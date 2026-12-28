import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiGet, apiPost, apiPut } from './apiClient';
import { API_ENDPOINTS } from '../constants/api';
import orderRecovery from './orderRecovery.cjs';

/**
 * =========================================================
 * HELPERS
 * =========================================================
 */

const normalizeText = (value, fallback = '') => {
  const normalized = String(value || '').trim();
  return normalized || fallback;
};

const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }

  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
  }

  return fallback;
};

const normalizeArray = (value) => {
  return Array.isArray(value) ? value : [];
};

const normalizeObject = (value) => {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
};

const resolveEndpoint = (endpoint, ...args) => {
  if (typeof endpoint === 'function') {
    return endpoint(...args);
  }

  if (typeof endpoint === 'string' && endpoint.trim()) {
    return endpoint;
  }

  return '';
};

const ensureEndpoint = (endpoint, label) => {
  const resolved = resolveEndpoint(endpoint);

  if (!resolved) {
    throw new Error(`Endpoint ${label} introuvable dans API_ENDPOINTS.orders`);
  }

  return resolved;
};

const ensureEndpointWithId = (endpoint, id, label) => {
  const normalizedId = normalizeText(id);

  if (!normalizedId) {
    throw new Error(`${label} : identifiant manquant.`);
  }

  const resolved = resolveEndpoint(endpoint, normalizedId);

  if (!resolved) {
    throw new Error(`Endpoint ${label} introuvable dans API_ENDPOINTS.orders`);
  }

  return resolved;
};

const resolveReferenceId = (value) => {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const nestedId = value._id ?? value.id;
    if (typeof nestedId === 'string' || typeof nestedId === 'number') {
      return String(nestedId).trim();
    }
  }

  return '';
};

const normalizeOrderItem = (item = {}) => {
  const itemId =
    resolveReferenceId(item?._id) ||
    resolveReferenceId(item?.id) ||
    resolveReferenceId(item?.menuItem);
  const menuItemId =
    resolveReferenceId(item?.menuItem) ||
    resolveReferenceId(item?._id) ||
    resolveReferenceId(item?.id);

  return {
    ...item,
    _id: itemId,
    id: itemId,
    menuItem: menuItemId || null,
    name: normalizeText(item?.name || item?.title || item?.nom, 'Article'),
    description: normalizeText(item?.description),
    image: normalizeText(item?.image),
    quantity: normalizeNumber(item?.quantity, 0),
    price: normalizeNumber(item?.price, 0),
  };
};

const normalizeOrder = (order = {}) => {
  const normalizedItemsSource = normalizeArray(
    order?.items || order?.orderItems || order?.products
  );

  return {
    ...order,
    _id: order?._id || order?.id || '',
    id: order?.id || order?._id || '',
    user: order?.user || null,
    restaurant: order?.restaurant || null,
    deliveryPerson: order?.deliveryPerson || order?.driver || null,
    items: normalizedItemsSource.map(normalizeOrderItem),
    totalPrice: normalizeNumber(order?.totalPrice, 0),
    subtotal: normalizeNumber(order?.subtotal, 0),
    deliveryFee: normalizeNumber(order?.deliveryFee, 0),
    currency: normalizeText(order?.currency, 'EUR'),
    status: normalizeText(order?.status, 'En attente'),
    paymentStatus: normalizeText(order?.paymentStatus, ''),
    deliveryAddress: normalizeText(order?.deliveryAddress),
    note: normalizeText(order?.note || order?.notes),
    tracking: normalizeObject(order?.tracking),
    createdAt: order?.createdAt || null,
    updatedAt: order?.updatedAt || null,
    estimatedDeliveryTime:
      order?.estimatedDeliveryTime || order?.eta || null,
    isPaid: normalizeBoolean(order?.isPaid, false),
  };
};

const extractOrders = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.orders)) return response.orders;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.data?.orders)) return response.data.orders;
  if (Array.isArray(response?.data?.items)) return response.data.items;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};

const extractOrder = (response) => {
  if (response?.order && typeof response.order === 'object') {
    return response.order;
  }

  if (response?.data?.order && typeof response.data.order === 'object') {
    return response.data.order;
  }

  if (response?.data && typeof response.data === 'object' && !Array.isArray(response.data)) {
    return response.data;
  }

  if (response && typeof response === 'object' && !Array.isArray(response)) {
    return response;
  }

  return null;
};

const normalizeOrdersPayload = (response) => {
  return {
    ...normalizeObject(response),
    orders: extractOrders(response).map(normalizeOrder).filter((order) => order?._id),
  };
};

const normalizeOrderPayload = (response) => {
  const order = extractOrder(response);

  if (!order) {
    return null;
  }

  return normalizeOrder(order);
};

/**
 * =========================================================
 * PUBLIC API
 * =========================================================
 */

export const getMyOrders = async (token) => {
  const endpoint = ensureEndpoint(API_ENDPOINTS?.orders?.myOrders, 'orders.myOrders');
  const response = await apiGet(endpoint, token);
  return normalizeOrdersPayload(response);
};

export const getRestaurantOrders = async (restaurantId, token) => {
  const endpoint = ensureEndpointWithId(
    API_ENDPOINTS?.orders?.restaurantOrders,
    restaurantId,
    'orders.restaurantOrders'
  );

  const response = await apiGet(endpoint, token);
  return normalizeOrdersPayload(response);
};

export const getOrderById = async (orderId, token) => {
  const endpoint = ensureEndpointWithId(
    API_ENDPOINTS?.orders?.byId,
    orderId,
    'orders.byId'
  );

  const response = await apiGet(endpoint, token);
  const order = normalizeOrderPayload(response);

  if (!order?._id) {
    throw new Error('Commande introuvable.');
  }

  return order;
};

const fingerprintPayload = (payload) => {
  // Keep the canonical payload aligned with the backend fingerprint. Do not
  // sort the items: order and per-item notes are part of the submitted request.
  const canonical = JSON.stringify({
    restaurant: String(payload?.restaurant || ''),
    items: normalizeArray(payload?.items).map((item) => ({
      menuItem: String(item?.menuItem || ''),
      quantity: Number(item?.quantity || 0),
      notes: normalizeText(item?.notes),
    })),
    deliveryAddress: normalizeText(payload?.deliveryAddress),
    notes: normalizeText(payload?.notes).slice(0, 500),
  });

  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
};

const getOrCreateIdempotencyKey = async (payload, clientId) =>
  orderRecovery.prepareRecovery(AsyncStorage, clientId, fingerprintPayload(payload));

// Prevent two rapid taps from racing through AsyncStorage and receiving two
// different idempotency keys for the same checkout payload.
// Keep the persisted v1 key until the order is resolved: changing its format
// could lose a previously created order. Compare complete intent in memory.
const semanticFingerprintPayload = (payload) => JSON.stringify({
  restaurant: String(payload?.restaurant || '').trim(),
  items: normalizeArray(payload?.items).map(item => ({
    menuItem: String(item?.menuItem || '').trim(), quantity: Number(item?.quantity || 0),
    notes: normalizeText(item?.notes).slice(0, 300),
  })),
  deliveryAddress: normalizeText(payload?.deliveryAddress),
  notes: normalizeText(payload?.notes).slice(0, 500),
  fulfillment: payload?.fulfillment === 'pickup' ? 'pickup' : 'delivery',
  scheduledFor: payload?.scheduledFor ?? null,
  tipAmount: Number(payload?.tipAmount ?? 0),
  promoCode: String(payload?.promoCode || '').trim().toUpperCase(),
  ageConfirmed: payload?.ageConfirmed === true || payload?.ageConfirmed === 'true',
  donationAmount: Number(payload?.donationAmount ?? 0),
  quotedTotal: payload?.quotedTotal == null ? null : Number(payload.quotedTotal),
  quotedCurrency: payload?.quotedTotal == null ? '' : String(payload?.quotedCurrency || '').trim().toUpperCase(),
  customerLocation: payload?.customerLocation ?? null,
});

const inFlightOrderRequests = new Map();

export const createOrder = async (payload, token, clientId) => {
  const endpoint = ensureEndpoint(API_ENDPOINTS?.orders?.create, 'orders.create');
  const storageKey = `@afroeat/pending-order:${fingerprintPayload(payload)}`;

  const semanticFingerprint = semanticFingerprintPayload(payload);
  // A session switch must never receive another account's pending response.
  // This token comparison is in-memory only, never persisted or logged.
  const authScope = typeof token === 'string' ? token.trim()
    : token && typeof token === 'object'
      ? String(token?.token || token?.accessToken || token?.access_token || token?.jwt || '').trim() : '';
  if (!authScope) throw Object.assign(new Error('Reconnecte-toi pour sécuriser la reprise de cette commande.'), {code:'ORDER_RECOVERY_STORAGE_UNAVAILABLE'});
  const pending = inFlightOrderRequests.get(storageKey);
  if (pending) {
    if (!authScope || pending.semanticFingerprint !== semanticFingerprint || pending.authScope !== authScope) {
      throw Object.assign(new Error('Une commande similaire est en cours. Consulte tes commandes avant de réessayer.'), { code: 'ORDER_INTENT_IN_FLIGHT' });
    }
    return pending.promise;
  }

  const requestPromise = (async () => {
    const prepared = await getOrCreateIdempotencyKey(payload, clientId);
    const { key } = prepared;

    // Keep the key if the request fails or the response cannot be identified.
    // A retry can then recover the original order instead of creating a duplicate.
    const response = await apiPost(
      endpoint,
      { ...payload, idempotencyKey: key },
      token,
      { headers: { 'Idempotency-Key': key } }
    );

    const order = normalizeOrderPayload(response);
    if (!order?._id) {
      throw new Error(
        'Réponse de création de commande invalide : identifiant introuvable. Réessaie pour récupérer la commande existante.'
      );
    }

    await orderRecovery.bindRecovery(AsyncStorage, prepared, order);

    // Keep the idempotency key until the payment/order flow is completed.
    // If the app loses the response or the user returns to checkout, a second
    // submit with the same cart must recover the original order, not create a
    // second payable order. The key is cleared after the server confirms the
    // selected payment method.

    return {
      ...normalizeObject(response),
      order,
    };
  })();

  inFlightOrderRequests.set(storageKey, { semanticFingerprint, authScope, promise: requestPromise });
  try {
    return await requestPromise;
  } finally {
    if (inFlightOrderRequests.get(storageKey)?.promise === requestPromise) {
      inFlightOrderRequests.delete(storageKey);
    }
  }
};

/**
 * Retire only an exact mapped order after fresh server-confirmed payment.
 */
export const retirePendingOrder = async (orderId, clientId, token) => {
  try {
    if (!/^[a-f0-9]{24}$/i.test(String(orderId || '')) || !/^[a-f0-9]{24}$/i.test(String(clientId || '')) || !token) return 0;
    const order = await getOrderById(orderId, token);
    return await orderRecovery.retireRecovery(AsyncStorage, {
      clientId, orderId, order,
      isBusy: (hash) => inFlightOrderRequests.has(`@afroeat/pending-order:${hash}`),
    });
  } catch { return 0; }
};

export const getOrderQuote = async (payload, token) => {
  const endpoint = ensureEndpoint(API_ENDPOINTS?.orders?.quote, 'orders.quote');
  return apiPost(endpoint, payload, token);
};

export const updateOrderStatus = async (orderId, status, token) => {
  const normalizedStatus = normalizeText(status);

  if (!normalizedStatus) {
    throw new Error('Statut de commande manquant.');
  }

  const endpoint = ensureEndpointWithId(
    API_ENDPOINTS?.orders?.updateStatus,
    orderId,
    'orders.updateStatus'
  );

  const response = await apiPut(
    endpoint,
    { status: normalizedStatus },
    token
  );

  return normalizeOrderPayload(response) || response;
};

export const assignDeliveryPerson = async (orderId, deliveryPerson, token) => {
  const normalizedDriverId = normalizeText(deliveryPerson);

  if (!normalizedDriverId) {
    throw new Error('Livreur manquant pour l’assignation.');
  }

  const endpoint = ensureEndpointWithId(
    API_ENDPOINTS?.orders?.assignDriver,
    orderId,
    'orders.assignDriver'
  );

  const response = await apiPut(
    endpoint,
    { deliveryPerson: normalizedDriverId },
    token
  );

  return normalizeOrderPayload(response) || response;
};

export const getOrderTracking = async (orderId, token) => {
  const endpoint = ensureEndpointWithId(
    API_ENDPOINTS?.orders?.track,
    orderId,
    'orders.track'
  );

  const response = await apiGet(endpoint, token);
  const normalizedResponse = normalizeObject(response);
  const order = normalizeOrderPayload(response);

  return {
    ...normalizedResponse,
    order,
    tracking:
      normalizeObject(normalizedResponse?.tracking) ||
      normalizeObject(order?.tracking) ||
      null,
  };
};

export const updateOrderDriverLocation = async (orderId, coords, token) => {
  const payload = normalizeObject(coords);

  if (
    !Number.isFinite(Number(payload?.latitude)) ||
    !Number.isFinite(Number(payload?.longitude))
  ) {
    throw new Error('Coordonnées livreur invalides.');
  }

  const endpoint = ensureEndpointWithId(
    API_ENDPOINTS?.orders?.driverLocation,
    orderId,
    'orders.driverLocation'
  );

  const response = await apiPut(endpoint, payload, token);

  return normalizeOrderPayload(response) || response;
};

/**
 * =========================================================
 * OPTIONAL HELPERS
 * =========================================================
 */

export const normalizeOrderItemData = (item) => {
  return normalizeOrderItem(item);
};

export const normalizeOrderData = (order) => {
  return normalizeOrder(order);
};

export const normalizeOrdersData = (response) => {
  return normalizeOrdersPayload(response);
};
