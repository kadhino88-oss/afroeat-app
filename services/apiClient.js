import requestAbortScope from './requestAbortScope.cjs';
import { API_BASE_URL, API_CONFIG } from '../constants/api';
import {
  isTokenAllowedForUrl,
  shouldLogoutOnUnauthorized,
} from './apiAuthPolicy';
const {createAbortScope,makeAbortError,throwIfCancelled}=requestAbortScope;

/**
 * =========================================================
 * CONSTANTS
 * =========================================================
 */

const DEFAULT_TIMEOUT = API_CONFIG?.timeout || 15000;

/**
 * =========================================================
 * HELPERS
 * =========================================================
 */

const normalizeBaseUrl = (url) => {
  return String(url ?? '').replace(/\/+$/, '');
};

const normalizeEndpoint = (endpoint) => {
  const value = String(endpoint ?? '').trim();

  if (!value) {
    return '';
  }

  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value;
  }

  return value.startsWith('/') ? value : `/${value}`;
};

const buildUrl = (endpoint) => {
  const cleanEndpoint = normalizeEndpoint(endpoint);

  if (!cleanEndpoint) {
    throw new Error('Endpoint API introuvable ou invalide.');
  }

  if (
    cleanEndpoint.startsWith('http://') ||
    cleanEndpoint.startsWith('https://')
  ) {
    return cleanEndpoint;
  }

  const baseUrl = normalizeBaseUrl(API_BASE_URL);

  if (!baseUrl) {
    throw new Error('API_BASE_URL est introuvable ou invalide.');
  }

  return `${baseUrl}${cleanEndpoint}`;
};

const normalizeToken = (token) => {
  if (typeof token === 'string') {
    const normalized = token.trim();
    return normalized || null;
  }

  if (token && typeof token === 'object') {
    const nestedToken =
      token?.token ||
      token?.accessToken ||
      token?.access_token ||
      token?.jwt ||
      '';

    const normalized = String(nestedToken ?? '').trim();
    return normalized || null;
  }

  return null;
};

const buildHeaders = (token = null, isJson = true, customHeaders = {}) => {
  const headers = {
    Accept: 'application/json',
    ...customHeaders,
  };

  const contentType = headers['Content-Type'];
  const hasCustomContentType =
    typeof contentType === 'string' && contentType.trim().length > 0;

  const isMultipart =
    hasCustomContentType &&
    String(contentType).toLowerCase() === 'multipart/form-data';

  if (isMultipart) {
    delete headers['Content-Type'];
  } else if (isJson && !hasCustomContentType) {
    headers['Content-Type'] = 'application/json';
  }

  const normalizedToken = normalizeToken(token);

  if (normalizedToken) {
    headers.Authorization = `Bearer ${normalizedToken}`;
  }

  return headers;
};

const invalidResponse = () => Object.assign(
  new Error('Le serveur a renvoyé une réponse incomplète ou illisible. Réessaie.'),
  { code: 'API_INVALID_RESPONSE' }
);

const parseResponseBody = async (response, method) => {
  if (method === 'HEAD' || [204, 205].includes(response.status)) {
    return null;
  }

  const contentType = (response?.headers?.get('content-type') || '').toLowerCase();
  const isJson = /(?:\/|\+)json(?:\s*;|\s*$)/.test(contentType);
  const text = await response.text();

  // An intermediary can return a maintenance/error page even with HTTP 200.
  // Never display its HTML or mistake it for successful API data.
  if (contentType.includes('text/html') || /^\s*<(?:!doctype\s+html|html|head|body)(?:\s|>)/i.test(text)) {
    if (response.ok) throw invalidResponse();
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    if (isJson) {
      if (response.ok) throw invalidResponse();
      return null;
    }
    return text || null;
  }
};

const extractErrorMessage = (response, data) => {
  if (typeof data === 'string' && data.trim()) {
    return data.trim();
  }

  if (data && typeof data === 'object') {
    if (typeof data.message === 'string' && data.message.trim()) {
      return data.message.trim();
    }

    if (typeof data.error === 'string' && data.error.trim()) {
      return data.error.trim();
    }

    if (typeof data.details === 'string' && data.details.trim()) {
      return data.details.trim();
    }

    if (typeof data.errors === 'string' && data.errors.trim()) {
      return data.errors.trim();
    }

    if (Array.isArray(data.errors) && data.errors.length > 0) {
      const firstError = data.errors.find(
        (item) => typeof item === 'string' && item.trim()
      );

      if (firstError) {
        return firstError.trim();
      }
    }
  }

  switch (response?.status) {
    case 400:
      return 'Requête invalide.';
    case 401:
      return 'Session expirée ou accès non autorisé.';
    case 403:
      return 'Accès refusé.';
    case 404:
      return 'Ressource introuvable.';
    case 409:
      return 'Conflit détecté.';
    case 422:
      return 'Données invalides.';
    case 429:
      return 'Trop de requêtes. Réessaie plus tard.';
    case 500:
      return 'Erreur interne du serveur.';
    case 502:
      return 'Serveur temporairement indisponible.';
    case 503:
      return 'Service indisponible.';
    case 504:
      return 'Le serveur met trop de temps à répondre.';
    default:
      return `Erreur API (${response?.status || 'inconnue'})`;
  }
};

const normalizeSuccessResponse = (data, response) => {
  if (data === null || data === undefined || data === '') {
    return {
      success: true,
      status: response?.status || 200,
    };
  }

  if (typeof data === 'object' && !Array.isArray(data)) {
    return {
      ...data,
      success: typeof data.success === 'boolean' ? data.success : true,
      status: Number.isFinite(Number(data.status))
        ? Number(data.status)
        : response?.status || 200,
    };
  }

  return data;
};

const handleResponse = async (response, method) => {
  const data = await parseResponseBody(response, method);

  if (!response.ok) {
    const serverFailure = response.status >= 500;
    const message = extractErrorMessage(response, serverFailure ? null : data);
    const error = new Error(message);

    error.status = response.status;
    error.data = serverFailure ? null : data;
    error.response = response;

    throw error;
  }

  return normalizeSuccessResponse(data, response);
};

/**
 * Session refusée par le serveur (jeton expiré, invalide, ou compte supprimé).
 * L'écran appelant ne peut rien y faire : on prévient l'application, qui déconnecte
 * l'utilisateur et le renvoie vers la connexion au lieu d'afficher une erreur sur chaque page.
 */
let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
};

// Tout 401 d'une requête authentifiée = session refusée, sauf routes de vérification
// d'identifiants (login, 2FA, mots de passe) où il signifie « identifiants incorrects ».
export const isSessionRejectedError = (error, token, endpoint = '') =>
  shouldLogoutOnUnauthorized({ status: error?.status, token, endpoint });

const request = async (
  method,
  endpoint,
  {
    body = null,
    token = null,
    isJson = true,
    headers = {},
    timeout = DEFAULT_TIMEOUT,
    retries = 1,
    signal: externalSignal,
  } = {}
) => {
  const url = buildUrl(endpoint);
  if (normalizeToken(token) && !isTokenAllowedForUrl(url, API_BASE_URL)) {
    throw new Error("Refus d'envoyer la session à un serveur non autorisé.");
  }
  const readOnly = ['GET', 'HEAD'].includes(method);
  // Never implicitly repeat a mutation after an ambiguous network result.
  const maxRetries = readOnly ? Math.max(0, Math.min(1, Number(retries) || 0)) : 0;
  let attempt = 0;

  while (true) {
    throwIfCancelled(externalSignal);
    const { signal, clear } = createAbortScope(timeout, externalSignal);

    try {
      const options = {
        method,
        headers: buildHeaders(token, isJson, headers),
        signal,
      };

      if (body !== null && body !== undefined) {
        options.body = isJson ? JSON.stringify(body) : body;
      }

      const response = await fetch(url, options);
      throwIfCancelled(externalSignal);
      const result=await handleResponse(response, method);
      throwIfCancelled(externalSignal);
      return result;
    } catch (error) {
      if(externalSignal?.aborted)throw makeAbortError();
      const isTimeout = signal.aborted || error?.name === 'AbortError';
      const errorMessage = String(error?.message || '').toLowerCase();
      const isNetworkFailure = !error?.status && error?.code !== 'API_INVALID_RESPONSE' &&
        /network request failed|networkerror|failed to fetch|fetch failed|load failed|^terminated$/.test(errorMessage);
      const isTransientServerError = [502, 503, 504].includes(
        Number(error?.status)
      );

      if (
        (isTimeout || isNetworkFailure || isTransientServerError) &&
        attempt < maxRetries
      ) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 300 * attempt));
        continue;
      }

      if (isTimeout) {
        throw new Error('La requête a expiré. Vérifie ta connexion et réessaie.');
      }

      if (isNetworkFailure) {
        const apiHost = String(API_CONFIG?.host || '').trim().toLowerCase();
        const isLocalApi = ['localhost', '127.0.0.1', '::1'].includes(apiHost);
        if (isLocalApi) {
          const apiPort = API_CONFIG?.port ? `:${API_CONFIG.port}` : '';
          throw new Error(
            `Le backend local est injoignable sur ${apiHost}${apiPort}. Démarre le backend puis réessaie.`
          );
        }

        throw new Error(
          'Impossible de contacter le serveur. Vérifie ta connexion.'
        );
      }

      if (unauthorizedHandler && isSessionRejectedError(error, token, url)) {
        try {
          unauthorizedHandler(normalizeToken(token));
        } catch {
          console.warn('Échec du traitement de la session expirée.');
        }
      }

      throw error;
    } finally {
      clear();
    }
  }
};

/**
 * =========================================================
 * PUBLIC API
 * =========================================================
 */

export const apiRequest = async (method, endpoint, options = {}) => {
  return request(method, endpoint, options);
};

export const apiGet = async (endpoint, token = null, options = {}) => {
  return request('GET', endpoint, {
    token,
    isJson: false,
    ...options,
  });
};

export const apiPost = async (
  endpoint,
  body = {},
  token = null,
  options = {}
) => {
  return request('POST', endpoint, {
    body,
    token,
    isJson: true,
    ...options,
  });
};

export const apiPut = async (
  endpoint,
  body = {},
  token = null,
  options = {}
) => {
  return request('PUT', endpoint, {
    body,
    token,
    isJson: true,
    ...options,
  });
};

export const apiPatch = async (
  endpoint,
  body = {},
  token = null,
  options = {}
) => {
  return request('PATCH', endpoint, {
    body,
    token,
    isJson: true,
    ...options,
  });
};

export const apiDelete = async (endpoint, token = null, options = {}) => {
  return request('DELETE', endpoint, {
    token,
    isJson: false,
    ...options,
  });
};

export const apiUpload = async (
  endpoint,
  formData,
  token = null,
  options = {}
) => {
  return request('POST', endpoint, {
    body: formData,
    token,
    isJson: false,
    ...options,
    headers: {
      'Content-Type': 'multipart/form-data',
      ...(options.headers || {}),
    },
  });
};
