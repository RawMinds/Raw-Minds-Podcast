/// <reference types="vite/client" />
import { sitePath } from './site-path';

type Episode = { id: string; title: string; thumbnail: string; url: string; watchUrl?: string; published: string };
type Feed = { episodes: Episode[]; checkedAt: string; stale?: boolean };

const showUrl = 'https://open.spotify.com/show/3I7hBJgYDdS8UQpbMl9bdt';

export function connectEpisodes() {
  const backdrop = document.querySelector<HTMLImageElement>('#episode-artwork')!;
  const link = document.querySelector<HTMLAnchorElement>('#latest-episode-link')!;
  const title = document.querySelector<HTMLElement>('#latest-episode-title')!;
  const status = document.querySelector<HTMLElement>('#episode-label')!;
  let active = '';
  let busy = false;
  const grid = document.querySelector<HTMLElement>('#episode-grid')!;
  const safeUrl = (value: string | undefined) => {
    try { const url = new URL(value || ''); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; }
  };
  function renderEpisodes(episodes: Episode[]) {
    grid.replaceChildren(...episodes.slice(0, 6).map(episode => {
      const card = document.createElement('a'); card.className = 'content-card episode-card';
      card.href = safeUrl(episode.watchUrl) || safeUrl(episode.url) || showUrl;
      const frame = document.createElement('div'); frame.className = 'content-image';
      const image = document.createElement('img'); image.src = safeUrl(episode.thumbnail); image.alt = episode.title; image.loading = 'lazy';
      const arrow = document.createElement('span'); arrow.textContent = '↗'; arrow.setAttribute('aria-hidden', 'true'); frame.append(image, arrow);
      const meta = document.createElement('p'); meta.className = 'eyebrow';
      const number = episode.title.match(/\bEp\.?\s*(\d+)/i)?.[1]; const date = new Date(episode.published);
      meta.textContent = [number ? `EPISODE ${number}` : 'RAW MINDS', Number.isNaN(+date) ? '' : date.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })].filter(Boolean).join(' / ');
      const heading = document.createElement('h3'); heading.textContent = episode.title.replace(/\s*[|l]\s*Raw Minds.*$/i, '');
      const action = document.createElement('span'); action.className = 'card-action'; action.textContent = episode.watchUrl ? 'WATCH EPISODE ↗' : 'LISTEN TO EPISODE ↗';
      card.append(frame, meta, heading, action); return card;
    }));
  }
  async function apply(feed: Feed) {
    const episode = feed.episodes?.[0];
    if (!episode || !safeUrl(episode.thumbnail)) return;
    renderEpisodes(feed.episodes);
    if (active === episode.id + episode.thumbnail) return;
    const image = new Image(); image.src = episode.thumbnail;
    try { await image.decode(); backdrop.src = image.src; backdrop.alt = `Episode artwork: ${episode.title}`; } catch { /* Keep backdrop while links remain available. */ }
    title.textContent = episode.title;
    link.href = safeUrl(episode.watchUrl) || safeUrl(episode.url) || showUrl;
    const number = episode.title.match(/\bEp\.?\s*(\d+)/i)?.[1];
    status.textContent = number ? `LATEST EPISODE / ${number}` : 'LATEST EPISODE';
    document.body.classList.add('episode-loaded');
    active = episode.id + episode.thumbnail;
  }
  async function loadFeed(path: string) {
    const response = await fetch(sitePath(path), { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Feed unavailable');
    await apply(await response.json());
  }
  async function refresh() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      if (import.meta.env.DEV) {
        await loadFeed('api/episodes');
      } else {
        await loadFeed('episodes-fallback.json');
      }
    } catch {
      if (import.meta.env.DEV && !active) {
        try { await loadFeed('episodes-fallback.json'); } catch { /* retain studio fallback */ }
      }
    } finally { busy = false; }
  }
  void refresh();
  const interval = setInterval(() => { void refresh(); }, 300000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  window.addEventListener('pagehide', () => clearInterval(interval), { once: true });
}
