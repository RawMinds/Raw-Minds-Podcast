import { sitePath } from './site-path';

type Kind = 'episodes' | 'clips' | 'guests';

type Entry = {
  title: string;
  slug?: string;
  image?: string;
  url?: string;
  watchUrl?: string;
  audioUrl?: string;
  podcastUrl?: string;
  description?: string;
  text?: string;
  season?: string | number;
  profession?: string;
  expertise?: string[];
  episodes?: string[];
};

const filenames: Record<Kind, string> = {
  episodes: '/episode-archive.json',
  guests: '/guests.json',
  clips: '/clips.json',
};

const collectionTitles = {
  episodes: 'Episode archive',
  guests: 'Meet the guests',
  clips: 'Clips & Shorts',
};

const homeSections = new Map([
  ['/home', 'top'], ['/about', 'about'], ['/apply', 'involved'],
  ['/contact', 'involved'], ['/sponsor', 'involved'], ['/support', 'involved'],
  ['/store', 'store'],
]);

function sectionFor(path: string) {
  return homeSections.get(path.replace(/\/$/, '').toLowerCase());
}

function readArchiveRoute(path: string) {
  const route = path.match(/^\/(episodes|guests|clips|shorts)(?:\/([\w-]+))?\/?$/i);
  if (!route) {
    if (/^\/series\/raw-minds(?:\/page\/\d+)?\/?$/i.test(path)) {
      return {collection: 'episodes' as Kind, slug: ''};
    }
    return;
  }
  const prefix = route[1].toLowerCase();
  return {collection: (prefix === 'shorts' ? 'clips' : prefix) as Kind, slug: route[2] || ''};
}

function entryPath(kind: Kind, entry: Entry): string {
  return '/' + kind + (entry.slug ? '/' + encodeURIComponent(entry.slug) : '');
}

function pagePath(): string {
  const base = sitePath('/');
  return location.pathname.startsWith(base)
    ? '/' + location.pathname.slice(base.length)
    : location.pathname;
}

function httpsUrl(value?: string): URL | undefined {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    // Older archive records can contain a relative link.
  }
}

function externalUrl(value?: string): string {
  const url = httpsUrl(value);
  if (!url || url.hostname === location.hostname ||
      /(^|\.)(rawminds\.ca|base44\.app|base44\.com)$/i.test(url.hostname)) return '';
  return url.href;
}

function videoUrl(entry: Entry, kind: Kind): string {
  if (kind === 'guests') return '';
  if (kind === 'episodes') {
    if (entry.watchUrl) return externalUrl(entry.watchUrl);
    return entry.url === entry.podcastUrl || entry.url === entry.audioUrl ? '' : externalUrl(entry.url);
  }
  const url = externalUrl(entry.url);
  if (url) return url;
  const thumbnail = httpsUrl(entry.image);
  const id = thumbnail && /(^|\.)ytimg\.com$/i.test(thumbnail.hostname)
    && thumbnail.pathname.match(/^\/vi\/([\w-]{11})\//)?.[1];
  return id ? `https://www.youtube.com/watch?v=${id}` : '';
}

export function connectArchives() {
  const dialog = document.querySelector<HTMLDialogElement>('#archive-dialog')!;
  const heading = dialog.querySelector<HTMLElement>('h2')!;
  const search = dialog.querySelector<HTMLInputElement>('input')!;
  const grid = dialog.querySelector<HTMLElement>('.archive-grid')!;
  const count = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const more = dialog.querySelector<HTMLButtonElement>('.load-more')!;
  const season = dialog.querySelector<HTMLSelectElement>('select')!;
  const details = document.createElement('dialog');
  details.className = 'archive-dialog';
  details.setAttribute('aria-labelledby', 'archive-entry-title');
  document.body.append(details);

  let entries: Entry[] = [];
  let limit = 12;
  let kind: Kind = 'episodes';
  let request = 0;
  const cache = new Map<Kind, Promise<Entry[]>>();

  function load(collection: Kind): Promise<Entry[]> {
    const cached = cache.get(collection);
    if (cached) return cached;
    const result = fetch(sitePath(filenames[collection])).then(async response => {
      if (!response.ok) throw new Error('Archive unavailable');
      return await response.json() as Entry[];
    }).catch(error => {
      cache.delete(collection);
      throw error;
    });
    cache.set(collection, result);
    return result;
  }

  const siteTitle = document.title;
  let navigation = 0;

  function navigate(path: string) {
    if (pagePath() + location.search + location.hash === path) return;
    history.pushState({rawMindsFrom: pagePath() + location.search + location.hash}, '', sitePath(path));
    void displayLocation();
  }

  function backFromPage() {
    if (typeof history.state?.rawMindsFrom === 'string') {
      history.back();
      return;
    }
    const route = readArchiveRoute(pagePath());
    const fallback = route?.slug ? '/' + route.collection : '/';
    history.replaceState(null, '', sitePath(fallback));
    void displayLocation();
  }

  function localLink(link: HTMLAnchorElement, path: string) {
    link.href = sitePath(path);
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      navigate(path);
    });
  }

  function showEntry(entry: Entry, collection: Kind) {
    const head = document.createElement('div');
    head.className = 'archive-head';
    const title = document.createElement('h2');
    title.id = 'archive-entry-title';
    title.textContent = entry.title;
    const backButton = document.createElement('button');
    backButton.type = 'button';
    backButton.className = 'close-archive';
    const from = history.state?.rawMindsFrom;
    const fromGuest = typeof from === 'string' && /^\/guests\/[\w-]+\/?$/.test(from);
    const fromHome = typeof from === 'string' && /^\/(?:home\/?)?(?:[?#]|$)/.test(from);
    backButton.textContent = fromGuest ? 'Back to guest profile' : fromHome ? 'Back to home' : 'Back to archive';
    backButton.addEventListener('click', backFromPage);
    head.append(title, backButton);

    const body = document.createElement('div');
    body.className = 'story-copy';
    if (collection === 'guests' && entry.profession && entry.description &&
        !entry.description.toLocaleLowerCase().startsWith(entry.profession.toLocaleLowerCase())) {
      const profession = document.createElement('p');
      profession.textContent = entry.profession;
      body.append(profession);
    }
    const description = document.createElement('p');
    description.style.whiteSpace = 'pre-line';
    description.textContent = entry.description || entry.profession || entry.text || '';
    body.append(description);
    if (collection === 'guests' && entry.expertise?.length) {
      const topics = document.createElement('p');
      topics.textContent = entry.expertise.join(' · ');
      body.append(topics);
    }
    const links = document.createElement('div');
    links.className = 'platform-links';
    function addLink(label: string, href?: string) {
      const url = externalUrl(href);
      if (!url) return;
      const link = document.createElement('a');
      link.href = url;
      link.textContent = label;
      links.append(link);
    }
    if (collection === 'guests') {
      addLink('Guest website ↗', entry.url);
    } else {
      addLink(collection === 'clips' ? 'Watch clip ↗' : 'Watch episode ↗', videoUrl(entry, collection));
      addLink('Open podcast ↗', entry.podcastUrl);
      const audioUrl = externalUrl(entry.audioUrl);
      if (audioUrl) {
        const player = document.createElement('audio');
        player.controls = true;
        player.preload = 'none';
        player.src = audioUrl;
        player.setAttribute('aria-label', entry.title);
        body.append(player);
      }
    }
    body.append(links);
    if (collection === 'guests' && entry.episodes?.length) {
      const appearances = document.createElement('section');
      body.append(appearances);
      const slugs = new Set(entry.episodes);
      void load('episodes').then(all => {
        const matches = all.filter(episode => episode.slug && slugs.has(episode.slug));
        if (!matches.length) return;
        const label = document.createElement('h3');
        label.textContent = 'Episodes with ' + entry.title;
        const list = document.createElement('ul');
        for (const episode of matches) {
          const item = document.createElement('li');
          const link = document.createElement('a');
          link.className = 'text-link';
          link.textContent = episode.title;
          localLink(link, entryPath('episodes', episode));
          item.append(link);
          list.append(item);
        }
        appearances.append(label, list);
      }).catch(() => { /* The saved biography remains available. */ });
    }

    details.replaceChildren(head, body);
    if (!details.open) details.showModal();
    document.body.classList.add('archive-open');
    details.scrollTop = 0;
    backButton.focus({preventScroll: true});
  }

  function render() {
    const query = search.value.toLocaleLowerCase().trim();
    const filtered = entries.filter(entry => {
      const entrySeason = String(entry.season || entry.text?.match(/\bS(\d+)\s*[·|]/)?.[1] || '');
      return (!season.value || season.value === entrySeason) && (!query ||
        [entry.title, entry.description, entry.text].join(' ').toLocaleLowerCase().includes(query));
    });
    grid.replaceChildren(...filtered.slice(0, limit).map(entry => {
      const article = document.createElement('article');
      article.className = 'content-card';
      const watch = videoUrl(entry, kind);
      const action = document.createElement('a');
      if (watch) {
        action.href = watch;
      } else {
        localLink(action, entryPath(kind, entry));
      }
      action.style.display = 'block';
      action.style.width = '100%';
      const frame = document.createElement('span');
      frame.className = 'content-image';
      frame.style.display = 'block';
      const src = httpsUrl(entry.image);
      if (src) {
        const image = document.createElement('img');
        image.src = src.href;
        image.alt = '';
        image.loading = 'lazy';
        frame.append(image);
      }
      const name = document.createElement('span');
      name.textContent = entry.title;
      const title = document.createElement('h3');
      action.append(frame, name);
      title.append(action);
      const hint = document.createElement('span');
      hint.className = 'card-action';
      hint.textContent = watch ? 'WATCH ↗' : kind === 'guests' ? 'Guest profile' : kind === 'clips' ? 'Clip details' : 'Episode details';
      action.append(document.createElement('br'), hint);
      article.append(title);
      if (watch && kind === 'episodes' && entry.slug) {
        const info = document.createElement('a');
        info.textContent = 'Episode details';
        info.className = 'text-link';
        localLink(info, entryPath(kind, entry));
        article.append(info);
      }
      if (entry.description) {
        const preview = document.createElement('p');
        const description = entry.description.trim();
        preview.textContent = description.length > 220 ? description.slice(0, 217).trimEnd() + '…' : description;
        article.append(preview);
      }
      return article;
    }));
    count.textContent = filtered.length ? `${Math.min(limit, filtered.length)} of ${filtered.length} ${kind}` : 'No matches. Try another name or topic.';
    more.hidden = limit >= filtered.length;
  }

  async function open(next: Kind) {
    kind = next;
    const token = ++request;
    entries = [];
    limit = 12;
    search.value = '';
    season.value = '';
    season.hidden = kind !== 'episodes';
    heading.textContent = collectionTitles[next];
    search.placeholder = kind === 'guests' ? 'Search guests or topics' : 'Search titles, guests or topics';
    grid.replaceChildren();
    count.textContent = 'Loading…';
    more.hidden = true;
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('archive-open');
    search.focus();
    try {
      const data = await load(next);
      if (token !== request) return;
      entries = data;
      render();
    } catch {
      if (token === request) count.textContent = 'The archive could not load. Close it and try again.';
    }
  }

  async function displayLocation() {
    const token = ++navigation;
    const route = readArchiveRoute(pagePath());
    if (!route) {
      if (details.open) details.close();
      if (dialog.open) dialog.close();
      document.title = siteTitle;
      const section = sectionFor(pagePath());
      if (section) {
        history.replaceState(history.state, '', sitePath('/') + location.search + '#' + section);
        document.getElementById(section)?.scrollIntoView();
      }
      return;
    }
    if (!route.slug) {
      if (details.open) details.close();
      document.title = collectionTitles[route.collection] + ' | Raw Minds';
      if (!dialog.open || kind !== route.collection) await open(route.collection);
      return;
    }
    try {
      const catalog = await load(route.collection);
      if (token !== navigation) return;
      const entry = catalog.find(record => record.slug === route.slug);
      if (entry) {
        document.title = entry.title + ' | Raw Minds';
        showEntry(entry, route.collection);
        return;
      }
      await showUnavailable(route.collection, 'This page could not be found. Browse the archive or search below.', token);
    } catch {
      if (token === navigation) {
        await showUnavailable(route.collection, 'The archive could not load. Close it and try again.', token);
      }
    }
  }

  async function showUnavailable(collection: Kind, message: string, token: number) {
    if (details.open) details.close();
    await open(collection);
    if (token === navigation) count.textContent = message;
  }

  document.querySelectorAll<HTMLAnchorElement>('a[data-archive]').forEach(link => {
    if (link.matches('.guest-card')) return;
    const target = link.dataset.archive as Kind;
    const isShorts = target === 'clips' && (link.textContent || '').toLowerCase().includes('shorts');
    localLink(link, isShorts ? '/shorts' : '/' + target);
  });
  const featuredGuests = document.querySelectorAll<HTMLAnchorElement>('.guest-card');
  if (featuredGuests.length) {
    void load('guests').then(catalog => {
      featuredGuests.forEach(link => {
        const title = link.querySelector('h3')?.textContent?.trim().toLocaleLowerCase();
        const guest = catalog.find(entry => entry.title.toLocaleLowerCase() === title);
        localLink(link, guest ? entryPath('guests', guest) : '/guests');
      });
    }).catch(() => {
      featuredGuests.forEach(link => localLink(link, '/guests'));
    });
  }

  dialog.querySelector<HTMLButtonElement>('.close-archive')!.addEventListener('click', backFromPage);
  for (const modal of [dialog, details]) modal.addEventListener('cancel', event => {
    event.preventDefault();
    backFromPage();
  });
  details.addEventListener('close', () => {
    if (details.open) return;
    details.replaceChildren();
    if (!dialog.open) document.body.classList.remove('archive-open');
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    ++request;
    if (!details.open) document.body.classList.remove('archive-open');
  });
  search.addEventListener('input', () => { limit = 12; render(); });
  season.addEventListener('change', () => { limit = 12; render(); });
  more.addEventListener('click', () => { limit += 12; render(); });
  window.addEventListener('popstate', () => { void displayLocation(); });
  const savedUrl = new URL(location.href);
  const restored = savedUrl.searchParams.get('rm_page');
  if (pagePath() === '/' && restored &&
      (readArchiveRoute(restored) || sectionFor(restored))) {
    savedUrl.searchParams.delete('rm_page');
    savedUrl.pathname = sitePath(restored);
    history.replaceState(null, '', savedUrl.pathname + savedUrl.search + savedUrl.hash);
  }
  void displayLocation();
}
