import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { apiGet } from '../services/apiClient';
import { API_ENDPOINTS } from '../constants/api';
import { readMarketplaceCommerceStatus } from '../services/marketplaceCommerce';

export default function useMarketplaceCommerce(enabled = true) {
  const [status, setStatus] = useState('checking');
  useFocusEffect(useCallback(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setStatus('checking');
    apiGet(API_ENDPOINTS.restaurants.commerceStatus, null, { signal: controller.signal, retries: 0 })
      .then(payload => { if (!controller.signal.aborted) setStatus(readMarketplaceCommerceStatus(payload)); })
      .catch(() => { if (!controller.signal.aborted) setStatus('unavailable'); });
    return () => controller.abort();
  }, [enabled]));
  return enabled ? status : 'unavailable';
}
