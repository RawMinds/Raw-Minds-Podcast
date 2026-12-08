import { defineConfig } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { episodeMiddleware } from './server/episodes.mjs';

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
      const collections = [
        ['episode-archive.json', ['episodes']],
        ['guests.json', ['guests']],
        ['clips.json', ['clips', 'shorts']],
      ];
      for (const [file, prefixes] of collections) {
        const records = JSON.parse(await readFile(resolve(outputDirectory, file), 'utf8'));
        for (const { slug } of records) {
          if (typeof slug !== 'string' || !/^[a-z0-9_-]+$/i.test(slug)) {
            throw new Error(`Invalid route slug in ${file}`);
          }
          for (const prefix of prefixes) routes.add(`${prefix}/${slug}`);
        }
      }
      for (const route of routes) {
        const directory = resolve(outputDirectory, route);
        await mkdir(directory, { recursive: true });
        const base = '../'.repeat(route.split('/').length);
        await writeFile(resolve(directory, 'index.html'), html.replace(homeBase, `<base href="${base}"`));
      }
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
