# Raw Minds independent website

The independent Raw Minds podcast website includes Erick's story and searchable directories of 163 published episodes, 96 guest profiles and 139 clips. The December 7, 2026 catalog includes an audio link for every episode.

## Run on your computer

Install Node.js 24 with npm, extract the ZIP and run these commands in the extracted folder.

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal. To run the feed tests, build the static site and review the production build, use the following commands.

```sh
npm test
npm run build
npm run preview
```

## Hosting

The production build writes to `dist/`. GitHub Pages serves the built files from `docs/` on the `rawminds-site` branch of the Raw-Minds-Podcast repository. To update the site, build the source, replace the contents of `docs/` with the contents of `dist/`, and retain the Pages files `.nojekyll` and, once the custom domain is configured, `CNAME`.

The development server fetches recent releases from the show's podcast and YouTube feeds. The production preview and deployed site use the included snapshot. Refresh the snapshot and rebuild when publishing additional episodes. The build generates individual entry pages for direct links on both the GitHub project address and the custom domain. External artwork and playback require an internet connection.

## Public features

Guest and sponsorship inquiries go to the show's public email address. Listeners can follow the show on Spotify or YouTube. The merchandise section is marked coming soon. Newsletter collection, online orders, donations, and the administrative workflows require separate services.
