// Uses the two public endpoints only: list active stories, and one story.
import { introImageUrl, sceneImageUrl } from '@shared/engine/imageSizes.js';
const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
export const SHARE_URL = import.meta.env.VITE_SHARE_URL || '';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { signal } = {}) {
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 15000);
  signal?.addEventListener('abort', () => ctrl.abort());
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError('We could not reach the stories right now. Check your connection and try again.', 0);
  } finally {
    clearTimeout(timeout);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.error?.message || `Request failed (${res.status}).`, res.status);
  return body;
}

// Small in-memory cache so going back to the list is instant.
let listCache = null;
const storyCache = new Map();
let footerCache = null;

export const api = {
  cachedList: () => listCache,
  async listStories({ force = false, signal } = {}) {
    if (listCache && !force) return listCache;
    listCache = await request('/public/stories', { signal });
    return listCache;
  },
  async getStory(id, { signal } = {}) {
    if (storyCache.has(id)) return storyCache.get(id);
    const { story } = await request(`/public/stories/${encodeURIComponent(id)}`, { signal });
    storyCache.set(id, story);
    return story;
  },
  /** Warm the story JSON and first images while the visitor hovers a card. */
  prefetch(id) {
    if (storyCache.has(id)) return;
    api.getStory(id).then((s) => {
      // The same sized files the player will ask for, so they come straight from the cache.
      const first = [...(s.scenes || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0];
      [introImageUrl(s), first && sceneImageUrl(s, first)].filter(Boolean).forEach((src) => {
        const img = new Image();
        img.src = src;
      });
    }).catch(() => {});
  },
  clearStoryCache: () => storyCache.clear(),
  /** Fonts uploaded in admin Settings (for story text); [] if they cannot load. */
  async getFonts() {
    try {
      return (await request('/public/fonts')).fonts || [];
    } catch {
      return []; // text falls back to the built-in fonts
    }
  },
  /** Intro footer (share buttons, logo, name) from admin Settings; null if it cannot load. */
  async getFooter({ signal } = {}) {
    if (footerCache) return footerCache;
    try {
      footerCache = (await request('/public/settings', { signal })).footer;
    } catch {
      return null; // the player falls back to the built-in footer
    }
    return footerCache;
  },
};
