import axios from 'axios';

const rawApiBase = String(import.meta.env.VITE_API_URL || '/api').trim().replace(/\/+$/, '');
const API_BASE = rawApiBase === '' ? '/api' : rawApiBase.endsWith('/api') ? rawApiBase : `${rawApiBase}/api`;
const BACKEND_ORIGIN = API_BASE.startsWith('http') ? API_BASE.replace(/\/api\/?$/, '') : '';

// Auth tokens stay in HttpOnly cookies; short-lived access token is kept in JS memory only (never localStorage)
let memoryCsrfToken = '';
let memoryAuthToken = '';
let refreshPromise = null;

export function setCsrfToken(token) {
  memoryCsrfToken = token || '';
}

export function getAuthToken() {
  return memoryAuthToken;
}

export function setAuthToken(token) {
  memoryAuthToken = token || '';
}

function getCookie(name) {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=')[1]) : '';
}

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 25000,
});

const NO_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/google',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
]);

api.interceptors.request.use((config) => {
  if (memoryAuthToken && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  const method = (config.method || 'get').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCookie('va_csrf') || memoryCsrfToken;
    if (csrf) {
      config.headers['X-CSRF-Token'] = csrf;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    if (response.data?.csrfToken) {
      setCsrfToken(response.data.csrfToken);
    }
    if (response.data?.token) {
      setAuthToken(response.data.token);
    }
    return response;
  },
  async (error) => {
    const originalConfig = error.config || {};
    const status = error.response?.status;
    const reqUrl = String(originalConfig.url || '').split('?')[0];

    if (status === 401 && !originalConfig._retry && !NO_REFRESH_PATHS.has(reqUrl)) {
      originalConfig._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(
              `${API_BASE}/auth/refresh`,
              {},
              {
                withCredentials: true,
                headers: (() => {
                  const csrf = getCookie('va_csrf') || memoryCsrfToken;
                  return csrf ? { 'X-CSRF-Token': csrf } : {};
                })(),
              }
            )
            .then((res) => {
              if (res.data?.csrfToken) setCsrfToken(res.data.csrfToken);
              if (res.data?.token) setAuthToken(res.data.token);
              return res.data;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        if (memoryAuthToken) {
          originalConfig.headers = {
            ...(originalConfig.headers || {}),
            Authorization: `Bearer ${memoryAuthToken}`,
          };
        }
        return api(originalConfig);
      } catch {
        setAuthToken('');
      }
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      'Something went wrong. Please try again.';
    return Promise.reject(Object.assign(error, { friendlyMessage: message }));
  }
);

export function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\r\n\0]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function resolveAssetUrl(url) {
  if (!isSafeUrl(url)) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/logo')) {
    return trimmed;
  }
  if (trimmed.startsWith('/uploads')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}${trimmed}` : trimmed;
  }
  return trimmed;
}

export default api;
