import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePodcast, parseYouTubeFeed, parseYouTubePage, matchArtwork } from './episodes.mjs';

test('RSS selects newest published episode, decodes titles, and excludes scheduled/invalid entries', () => {
  const item = (number, date) => `<item><guid>${number}</guid><title><![CDATA[Raw Minds & resilience | S2 Ep. ${number}]]></title><pubDate>${date}</pubDate><link>https://example.com/${number}</link><itunes:image href="https://example.com/${number}.jpg"/></item>`;
  const xml = `<rss><channel>${item(104,'25 Sep 2026 16:00:00 GMT')}${item(106,'09 Oct 2026 16:00:00 GMT')}${item(105,'02 Oct 2026 17:00:00 GMT')}${item(107,'bad-date')}</channel></rss>`;
  const episodes = parsePodcast(xml, Date.parse('03 Oct 2026 00:00:00 GMT'));
  assert.deepEqual(episodes.map(e => e.id), [105,104].map(String));
  assert.match(episodes[0].title, /& resilience/);
});

test('Artwork follows the matching podcast episode rather than a newer unrelated upload', () => {
  const episodes = [{ title:'Raw Minds S2 Ep. 105', thumbnail:'https://example.com/podcast.jpg' }];
  const videos = [{ title:'Trailer', thumbnail:'https://example.com/trailer.jpg' }, { title:'Raw Minds S2 Ep. 105', thumbnail:'https://example.com/105.jpg',url:'https://youtube.com/watch?v=episode105'}];
  assert.equal(matchArtwork(episodes,videos)[0].thumbnail, 'https://example.com/105.jpg');
  assert.equal(matchArtwork(episodes,[])[0].thumbnail, episodes[0].thumbnail);
  assert.equal(matchArtwork(episodes,[{...videos[1],thumbnail:'javascript:bad'}])[0].thumbnail, episodes[0].thumbnail);
});

test('YouTube RSS ignores shorts without an episode marker', () => {
  const data = parseYouTubeFeed('<feed><entry><yt:videoId>short</yt:videoId><title>A short</title></entry><entry><yt:videoId>episode</yt:videoId><title>Raw Minds Ep. 105</title><media:group><media:thumbnail url="https://example.com/105.jpg"/></media:group><link href="https://youtube.com/watch?v=episode"/></entry></feed>');
  assert.equal(data.length,1); assert.equal(data[0].id,'episode');
});

test('Public page fallback reads visible video metadata from both supported layouts', () => {
  const data = {contents:[{lockupViewModel:{contentId:'new', metadata:{lockupMetadataViewModel:{title:{content:'Raw Minds Ep. 105'}}},contentImage:{thumbnailViewModel:{image:{sources:[{url:'https://example.com/small.jpg',width:100},{url:'https://example.com/large.jpg',width:720}]}}}}},{videoRenderer:{videoId:'old',title:{runs:[{text:'Raw Minds Ep. 104'}]},thumbnail:{thumbnails:[{url:'https://example.com/104.jpg'}]}}}]};
  const result = parseYouTubePage(`<script>var ytInitialData = ${JSON.stringify(data)};</script>`);
  assert.equal(result[0].thumbnail,'https://example.com/large.jpg');
  assert.equal(result[1].id,'old');
  assert.deepEqual(parseYouTubePage('<html>Service unavailable</html>'),[]);
});
