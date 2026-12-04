import axios from 'axios';

const rawApiBase = String(import.meta.env.VITE_API_URL || '/api').trim().replace(/\/+$/, '');
const API_BASE = rawApiBase === '' ? '/api' : rawApiBase.endsWith('/api') ? rawApiBase : `${rawApiBase}/api`;
const BACKEND_ORIGIN = API_BASE.startsWith('http') ? API_BASE.replace(/\/api\/?$/, '') : '';
const TOKEN_STORAGE_KEY = 'va_auth_token';

let memoryCsrfToken = '';
let memoryAuthToken = '';

try {
  memoryAuthToken = localStorage.getItem(TOKEN_STORAGE_KEY) || '';
} catch {
  memoryAuthToken = '';
}

export function setCsrfToken(token) {
  if (token) memoryCsrfToken = token;
}

export function getAuthToken() {
  return memoryAuthToken;
}

export function setAuthToken(token) {
  memoryAuthToken = token || '';
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage quota/privacy mode errors
  }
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
});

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
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      'Something went wrong. Please try again.';
    return Promise.reject(Object.assign(error, { friendlyMessage: message }));
  }
);

export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('/logo')) {
    return url;
  }
  if (url.startsWith('/uploads')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}${url}` : url;
  }
  return url;
}

export default api;
