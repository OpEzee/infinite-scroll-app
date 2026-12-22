import axios from 'axios';

// Default '/api' = same origin, forwarded by Vite to the API (works from any device on the network).
export const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'sf_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY),
  set(token, remember) {
    this.clear();
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  },
};

export const http = axios.create({ baseURL: API_URL, timeout: 30000 });

http.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !err.config?.url?.includes('/auth/login')) {
      tokenStore.clear();
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    return Promise.reject(err);
  },
);

/** Human-readable message from an axios error. */
export function errorMessage(err, fallback = 'Something went wrong.') {
  if (err?.code === 'ERR_NETWORK') return 'Cannot reach the server. Check that the API is running.';
  return err?.response?.data?.error?.message || err?.message || fallback;
}

export const errorDetails = (err) => err?.response?.data?.error?.details || [];

/** Who saved the story and when, if a save or publish was refused because it changed meanwhile; else null. */
export function storyChanged(err) {
  const error = err?.response?.data?.error;
  return err?.response?.status === 409 && error?.code === 'story_changed' ? error.data || {} : null;
}

// ---- endpoints --------------------------------------------------------------------
export const authApi = {
  login: (body) => http.post('/auth/login', body).then((r) => r.data),
  me: () => http.get('/auth/me').then((r) => r.data.admin),
  updateProfile: (body) => http.patch('/auth/me', body).then((r) => r.data.admin),
  changePassword: (body) => http.post('/auth/change-password', body).then((r) => r.data),
};

export const storiesApi = {
  list: (params) => http.get('/stories', { params }).then((r) => r.data),
  get: (id) => http.get(`/stories/${id}`).then((r) => r.data.story),
  create: (body) => http.post('/stories', body).then((r) => r.data.story),
  /** `body.contentVersion`: the version the content is based on (409 `story_changed` if it moved on). */
  update: (id, body) => http.put(`/stories/${id}`, body).then((r) => r.data.story),
  remove: (id) => http.delete(`/stories/${id}`),
  setStatus: (id, status) => http.patch(`/stories/${id}/status`, { status }).then((r) => r.data.story),
  publish: (id, contentVersion) => http.post(`/stories/${id}/publish`, { contentVersion }).then((r) => r.data.story),
  duplicate: (id) => http.post(`/stories/${id}/duplicate`).then((r) => r.data.story),
  stats: () => http.get('/dashboard/stats').then((r) => r.data),
};

export const uploadsApi = {
  /** `storyId`: save into that story's folder; `scope: 'footer'` for the footer logo. */
  upload(file, onProgress, signal, { storyId, scope } = {}) {
    const form = new FormData();
    // Fields before the file, so the server knows them when the file arrives.
    if (storyId) form.append('storyId', storyId);
    if (scope) form.append('scope', scope);
    form.append('images', file);
    return http
      .post('/uploads/images', form, {
        signal,
        timeout: 0,
        onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
      })
      .then((r) => r.data.images[0]);
  },
  remove: (id) => http.delete(`/uploads/${id}`),
};

/** Site-wide settings (admins can save; editors can read). */
export const settingsApi = {
  getFooter: () => http.get('/settings/footer').then((r) => r.data.footer),
  // Same footer, readable without signing in (login page logo).
  getPublicFooter: () => http.get('/public/settings').then((r) => r.data.footer),
  saveFooter: (footer) => http.put('/settings/footer', footer).then((r) => r.data.footer),
  resetFooter: () => http.delete('/settings/footer').then((r) => r.data.footer),
};

/** Fonts uploaded in Settings → Fonts (admins can change; editors can read). */
export const fontsApi = {
  list: () => http.get('/fonts').then((r) => r.data.fonts),
  /** `items` = [{ file, weight, style }] added to the font family `family`. */
  upload(family, items, onProgress) {
    const form = new FormData();
    form.append('family', family);
    form.append('variants', JSON.stringify(items.map(({ weight, style }) => ({ weight, style }))));
    items.forEach(({ file }) => form.append('files', file));
    return http
      .post('/fonts', form, {
        timeout: 0,
        onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
      })
      .then((r) => r.data.font);
  },
  removeFile: (id, key) => http.delete(`/fonts/${id}/files/${key}`).then((r) => r.data.font),
  remove: (id) => http.delete(`/fonts/${id}`),
};
