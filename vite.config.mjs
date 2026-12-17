import { defineConfig } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { episodeMiddleware } from './server/episodes.mjs';

function routeSeo(route, record){
  const home='https://rawminds.ca/';
  const [kind,slug]=route.split('/');
  const canonicalKind=kind==='shorts'?'clips':kind;
  const collections={episodes:['Episode archive | Raw Minds','Explore podcast conversations about men’s mental health, recovery, addiction, trauma and fatherhood.'],guests:['Guests | Raw Minds Podcast','Meet the guests sharing lived experience and expert insights on Raw Minds with Erick.'],clips:['Clips and Shorts | Raw Minds Podcast','Watch short clips from Raw Minds conversations about men’s mental health and recovery.']};
  if(!collections[canonicalKind]) return {canonical:home,indexable:false};
  const canonical=home+canonicalKind+(slug?'/'+slug:'')+'/';
  const fallback=collections[canonicalKind];
  const clean=String(record?.description||record?.profession||'').replace(/\s+/g,' ').trim();
  const description=clean?clean.length<=155?clean:clean.slice(0,152).replace(/\s+\S*$/,'')+'…':fallback[1];
  const title=record?.title?String(record.title).trim().slice(0,110)+(String(record.title).includes('Raw Minds')?'':' | Raw Minds'):fallback[0];
  return {canonical,title,description,indexable:kind!=='shorts'};
}

function applyRouteMetadata(html,seo){
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let out=html.replace(/<link rel="canonical" href="[^"]*"[^>]*>/,()=>`<link rel="canonical" href="${escape(seo.canonical)}" />`)
    .replace(/<meta property="og:url" content="[^"]*"[^>]*>/,()=>`<meta property="og:url" content="${escape(seo.canonical)}" />`);
  if(!seo.title)return out;
  return out.replace(/<title>[^<]*<\/title>/,()=>`<title>${escape(seo.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"[^>]*>/,()=>`<meta name="description" content="${escape(seo.description)}" />`)
    .replace(/<meta property="og:title" content="[^"]*"[^>]*>/,()=>`<meta property="og:title" content="${escape(seo.title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*"[^>]*>/,()=>`<meta property="og:description" content="${escape(seo.description)}" />`)
    .replace(/<script type="application\/ld\+json" id="raw-minds-schema">[\s\S]*?<\/script>/,'');
}

function publishedEntryPages() {
  let outputDirectory;
  return {
    name: 'raw-minds-entry-pages',
    apply: 'build',
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const html = await readFile(resolve(outputDirectory, 'index.html'), 'utf8');
      const homeBase = '<base href="./"';
      if (!html.includes(homeBase)) throw new Error('The home page needs a relative base URL.');
      const routes = new Set([
        'home', 'about', 'episodes', 'guests', 'clips', 'shorts',
        'apply', 'contact', 'sponsor', 'support', 'store',
      ]);
      const entries = new Map();
      const sitemap = new Set(['https://rawminds.ca/']);
      const collections = [
        ['episode-archive.json', ['episodes']],
        ['guests.json', ['guests']],
        ['clips.json', ['clips', 'shorts']],
      ];
      for (const [file, prefixes] of collections) {
        const records = JSON.parse(await readFile(resolve(outputDirectory, file), 'utf8'));
        for (const record of records) {
          const { slug } = record;
          if (typeof slug !== 'string' || !/^[a-z0-9_-]+$/i.test(slug)) {
            throw new Error(`Invalid route slug in ${file}`);
          }
          for (const prefix of prefixes) {
            const route = `${prefix}/${slug}`;
            routes.add(route);
            entries.set(route, record);
          }
        }
      }
      for (const route of routes) {
        const directory = resolve(outputDirectory, route);
        await mkdir(directory, { recursive: true });
        const base = '../'.repeat(route.split('/').length);
        const seo = routeSeo(route, entries.get(route));
        if (seo.indexable) sitemap.add(seo.canonical);
        const page = html.replace(homeBase, `<base href="${base}"`);
        await writeFile(resolve(directory, 'index.html'), applyRouteMetadata(page, seo));
      }
      const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + [...sitemap].map(url => `  <url><loc>${url}</loc></url>`).join('\n') + '\n</urlset>\n';
      await writeFile(resolve(outputDirectory, 'sitemap.xml'), xml);
      await writeFile(resolve(outputDirectory, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://rawminds.ca/sitemap.xml\n');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [publishedEntryPages(), {
    name: 'raw-minds-episodes',
    configureServer(server) { server.middlewares.use(episodeMiddleware); },
    configurePreviewServer(server) { server.middlewares.use(episodeMiddleware); },
  }],
});
