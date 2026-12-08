import { XMLParser } from 'fast-xml-parser';

export const PODCAST_FEED = 'https://anchor.fm/s/ebf7736c/podcast/rss';
export const YOUTUBE_FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=UCDyhCV_FyIL4wHl9spZUYcg';
const CHANNEL_VIDEOS = 'https://www.youtube.com/@RawMinds-cs3ci/videos';
const parser = new XMLParser({ ignoreAttributes: false, processEntities: true, parseTagValue: false });
const list = value => Array.isArray(value) ? value : value ? [value] : [];
const text = value => typeof value === 'string' ? value : value?.['#text'] || '';
const episodeNumber = title => title.match(/\bEp\.?\s*(\d+)/i)?.[1];
const validImage = url => { try { return new URL(url).protocol === 'https:'; } catch { return false; } };

export function parsePodcast(xml, now = Date.now()) {
  const channel = parser.parse(xml)?.rss?.channel;
  return list(channel?.item).map(item => ({
    id: text(item.guid), title: text(item.title), url: text(item.link),
    published: Number.isFinite(Date.parse(item.pubDate)) ? new Date(item.pubDate).toISOString() : '',
    thumbnail: item['itunes:image']?.['@_href'] || channel?.['itunes:image']?.['@_href'],
  })).filter(item => item.title && validImage(item.thumbnail) && Date.parse(item.published) <= now)
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
}

export function parseYouTubeFeed(xml) {
  return list(parser.parse(xml)?.feed?.entry).map(entry => ({
    id: entry['yt:videoId'], title: text(entry.title),
    thumbnail: entry['media:group']?.['media:thumbnail']?.['@_url'],
    url: entry.link?.['@_href'],
  })).filter(entry => entry.id && episodeNumber(entry.title));
}

// Public Videos page is a fallback when YouTube's RSS endpoint returns 404.
export function parseYouTubePage(html) {
  const match = html.match(/var ytInitialData = (.*?);<\/script>/s);
  if (!match) return [];
  const data = JSON.parse(match[1]);
  const output = [];
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    const model = node.lockupViewModel;
    const legacy = node.videoRenderer;
    if (model?.contentId) {
      const title = model.metadata?.lockupMetadataViewModel?.title?.content || '';
      const images = model.contentImage?.thumbnailViewModel?.image?.sources || [];
      if (episodeNumber(title)) output.push({ id: model.contentId, title,
        thumbnail: images.toSorted((a,b) => b.width-a.width)[0]?.url,
        url: `https://www.youtube.com/watch?v=${model.contentId}` });
      return;
    }
    if (legacy?.videoId && !legacy.upcomingEventData) {
      const title = legacy.title?.runs?.map(run => run.text).join('') || '';
      if (episodeNumber(title)) output.push({ id: legacy.videoId, title,
        thumbnail: legacy.thumbnail?.thumbnails?.at(-1)?.url,
        url: `https://www.youtube.com/watch?v=${legacy.videoId}` });
      return;
    }
    Object.values(node).forEach(walk);
  }
  walk(data.contents);
  return output;
}

export function matchArtwork(episodes, videos) {
  return episodes.slice(0, 12).map(episode => {
    const number = episodeNumber(episode.title);
    const video = videos.find(item => number && episodeNumber(item.title) === number);
    return video && validImage(video.thumbnail)
      ? { ...episode, thumbnail: video.thumbnail, watchUrl: video.url }
      : episode;
  });
}

let cache;
let lastCheck = 0;
let inFlight;
async function getText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'RawMindsWebsite/1.0' } });
  if (!response.ok) throw new Error(`Feed returned ${response.status}`);
  return response.text();
}
export async function getEpisodes() {
  if (cache && Date.now() - lastCheck < 300000) return cache;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const podcast = parsePodcast(await getText(PODCAST_FEED));
      if (!podcast.length) throw new Error('No published podcast episodes');
      let videos = [];
      try { videos = parseYouTubeFeed(await getText(YOUTUBE_FEED)); } catch { /* public page fallback */ }
      if (!videos.length) {
        try { videos = parseYouTubePage(await getText(CHANNEL_VIDEOS)); } catch { /* retain RSS artwork */ }
      }
      cache = { episodes: matchArtwork(podcast, videos), checkedAt: new Date().toISOString(), stale: false };
      lastCheck = Date.now();
      return cache;
    } catch (error) {
      if (cache) { lastCheck = Date.now() - 240000; return { ...cache, stale: true }; }
      throw error;
    } finally { inFlight = undefined; }
  })();
  return inFlight;
}

export async function episodeMiddleware(req, res, next) {
  if (req.url?.split('?')[0] !== '/api/episodes') return next();
  try {
    const result = await getEpisodes();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(result));
  } catch {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Episode feed temporarily unavailable' }));
  }
}
