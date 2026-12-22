import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeMerchantLogo, restaurantLogo } from '../services/merchantBrand';
import { API_BASE_URL } from '../constants/api';
import { createCartStorageCoordinator } from '../services/cartStorageCoordinator';

const CartContext = createContext(null);

/**
 * =========================================================
 * STORAGE
 * =========================================================
 */

const STORAGE_KEY = '@afroeat_cart_v2';

/**
 * =========================================================
 * HELPERS CORE
 * =========================================================
 */

const normalizeText = (value, fallback = '') => {
  const normalized = String(value ?? '').trim();
  return normalized || fallback;
};

const normalizeNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeQuantity = (value, fallback = 1) => {
  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.max(1, Math.floor(parsed));
};

const isPlainObject = (value) => {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
};

/**
 * =========================================================
 * NORMALIZE RESTAURANT
 * =========================================================
 */

const normalizeRestaurant = (restaurant) => {
  if (!isPlainObject(restaurant)) {
    return null;
  }

  return {
    ...restaurant,
    _id: restaurant?._id || restaurant?.id || null,
    id: restaurant?.id || restaurant?._id || null,
    name: normalizeText(restaurant?.name, 'Restaurant'),
    image: normalizeText(restaurant?.image || restaurant?.coverImage),
    coverImage: normalizeText(restaurant?.coverImage || restaurant?.image),
    currency: normalizeText(restaurant?.currency, 'EUR'),
  };
};

/**
 * =========================================================
 * NORMALIZE ITEM
 * =========================================================
 */

const normalizeCartItem = (item) => {
  if (!isPlainObject(item)) {
    return null;
  }

  const menuItem = item?.menuItem;
  const populatedMenuItemId = isPlainObject(menuItem)
    ? menuItem?._id || menuItem?.id
    : null;
  const scalarMenuItemId =
    typeof menuItem === 'string' || typeof menuItem === 'number'
      ? menuItem
      : null;
  // Prefer the actual catalog item's ID over a cart-row ID or populated object.
  const itemId =
    populatedMenuItemId || scalarMenuItemId || item?._id || item?.id || item?.menuItemId;

  if (!itemId || typeof itemId === 'object') {
    return null;
  }

  const restaurantObject =
    isPlainObject(item?.restaurant) ? normalizeRestaurant(item.restaurant) : null;

  const populatedRestaurantLogo = restaurantLogo(item?.restaurant, API_BASE_URL);

  const restaurantId =
    item?.restaurantId ||
    restaurantObject?._id ||
    restaurantObject?.id ||
    (typeof item?.restaurant === 'string' ? item.restaurant : null) ||
    null;

  return {
    ...item,
    _id: itemId,
    id: itemId,
    menuItem: itemId,

    name: normalizeText(item?.name || item?.title || item?.nom, 'Article'),
    description: normalizeText(
      item?.description || item?.desc,
      'Aucune description'
    ),
    image: normalizeText(item?.image || item?.photo || item?.thumbnail),
    price: Math.max(0, normalizeNumber(item?.price, 0)),
    quantity: normalizeQuantity(item?.quantity, 1),
    currency: normalizeText(item?.currency || restaurantObject?.currency, 'EUR'),

    restaurantId,
    restaurant: restaurantObject || restaurantId || null,
    restaurantName: normalizeText(
      item?.restaurantName || restaurantObject?.name
    ),
    restaurantLogo: normalizeMerchantLogo(item?.restaurantLogo) || populatedRestaurantLogo,
    restaurantImage: normalizeText(
      item?.restaurantImage ||
        restaurantObject?.image ||
        restaurantObject?.coverImage
    ),
  };
};

const normalizeCartItems = (items) => {
  return Array.isArray(items)
    ? items.map(normalizeCartItem).filter(Boolean)
    : [];
};

export const CartProvider = ({ children }) => {
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const cartStorageRef = useRef(null);
  const hydrationCount = useRef(0);

  if (cartStorageRef.current === null) {
    cartStorageRef.current = createCartStorageCoordinator({
      storage: AsyncStorage,
      key: STORAGE_KEY,
      normalize: normalizeCartItems,
      onItems: setCartItems,
      onError: (operation) => console.warn('Panier : stockage local indisponible.', operation),
    });
  }

  const hydrate = useCallback(async () => {
    hydrationCount.current += 1;
    setLoading(true);
    try {
      return await cartStorageRef.current.hydrate();
    } finally {
      hydrationCount.current -= 1;
      if (hydrationCount.current === 0) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void hydrate();
    }, 0);
    return () => clearTimeout(timer);
  }, [hydrate]);

  /**
   * =========================================================
   * RULES
   * =========================================================
   */

  const ensureSingleRestaurant = useCallback((currentItems, incomingItem) => {
    const existingRestaurantId = currentItems?.[0]?.restaurantId || null;
    const incomingRestaurantId = incomingItem?.restaurantId || null;

    if (
      currentItems.length > 0 &&
      existingRestaurantId &&
      incomingRestaurantId &&
      String(existingRestaurantId) !== String(incomingRestaurantId)
    ) {
      throw new Error(
        'Tu ne peux pas ajouter des articles de plusieurs restaurants dans le même panier.'
      );
    }
  }, []);

  /**
   * =========================================================
   * ADD
   * =========================================================
   */

  const addToCart = useCallback(
    async (item) => {
      const normalizedItem = normalizeCartItem(item);

      if (!normalizedItem?._id) {
        throw new Error('Article panier invalide.');
      }

      return cartStorageRef.current.update((currentItems) => {
        ensureSingleRestaurant(currentItems, normalizedItem);
        const exists = currentItems.some(
          (cartItem) => String(cartItem._id) === String(normalizedItem._id)
        );
        if (!exists) return [...currentItems, normalizedItem];

        return currentItems.map((cartItem) =>
          String(cartItem._id) === String(normalizedItem._id)
            ? {
                ...cartItem,
                restaurantLogo: normalizedItem.restaurantLogo || cartItem.restaurantLogo,
                quantity: normalizeQuantity(
                  normalizeNumber(cartItem.quantity, 1) +
                    normalizeQuantity(normalizedItem.quantity, 1)
                ),
              }
            : cartItem
        );
      });
    },
    [ensureSingleRestaurant]
  );

  const removeFromCart = useCallback(async (id) => {
    const safeId = normalizeText(id);
    if (!safeId) return;
    return cartStorageRef.current.update((currentItems) =>
      currentItems.filter((item) => String(item._id) !== safeId)
    );
  }, []);

  const updateQuantity = useCallback(async (id, quantity) => {
    const safeId = normalizeText(id);
    const parsedQty = Number(quantity);
    if (!safeId) return;
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) return removeFromCart(safeId);
    return cartStorageRef.current.update((currentItems) =>
      currentItems.map((item) =>
        String(item._id) === safeId
          ? { ...item, quantity: normalizeQuantity(parsedQty, 1) }
          : item
      )
    );
  }, [removeFromCart]);

  const clearCart = useCallback(async () => {
    await cartStorageRef.current.update(() => []);
    return true;
  }, []);

  const replaceCart = useCallback(
    (items) => cartStorageRef.current.update(() => items),
    []
  );

  /**
   * =========================================================
   * TOTALS
   * =========================================================
   */

  const totals = useMemo(() => {
    const items = cartItems.reduce((sum, item) => {
      return sum + normalizeQuantity(item?.quantity, 1);
    }, 0);

    const subtotal = cartItems.reduce((sum, item) => {
      return (
        sum +
        Math.max(0, normalizeNumber(item?.price, 0)) *
          normalizeQuantity(item?.quantity, 1)
      );
    }, 0);

    return {
      items,
      subtotal: Number(subtotal.toFixed(2)),
      delivery: null,
      total: null,
    };
  }, [cartItems]);

  const totalPrice = useMemo(() => totals.total, [totals]);

  /**
   * =========================================================
   * HELPERS EXPORT
   * =========================================================
   */

  const getTotalItems = useCallback(() => totals.items, [totals]);

  const getTotalPrice = useCallback(() => totals.total, [totals]);

  const getRestaurantId = useCallback(() => {
    return cartItems?.[0]?.restaurantId || null;
  }, [cartItems]);

  const getRestaurantName = useCallback(() => {
    return cartItems?.[0]?.restaurantName || '';
  }, [cartItems]);

  const getRestaurantImage = useCallback(() => {
    return cartItems?.[0]?.restaurantImage || '';
  }, [cartItems]);

  const hasItems = useMemo(() => cartItems.length > 0, [cartItems]);

  /**
   * =========================================================
   * CONTEXT VALUE
   * =========================================================
   */

  const value = useMemo(
    () => ({
      cartItems,
      loading,
      hasItems,

      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      replaceCart,

      totals,
      totalPrice,

      getTotalItems,
      getTotalPrice,
      getRestaurantId,
      getRestaurantName,
      getRestaurantImage,

      refreshCart: hydrate,
    }),
    [
      cartItems,
      loading,
      hasItems,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      replaceCart,
      totals,
      totalPrice,
      getTotalItems,
      getTotalPrice,
      getRestaurantId,
      getRestaurantName,
      getRestaurantImage,
      hydrate,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

/**
 * =========================================================
 * HOOK
 * =========================================================
 */

export const useCart = () => {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error('useCart doit être utilisé à l’intérieur de CartProvider');
  }

  return context;
};
