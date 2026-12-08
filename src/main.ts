import './style.css';
import './content.css';
import './raw-title.css';
import './depth-motion.css';
import { installDepthMotion } from './depth-motion';
import { connectEpisodes } from './episodes';
import { connectArchives } from './archive';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const journey = $<HTMLElement>('.journey');
const stage = $<HTMLElement>('.stage');
const hero = $<HTMLElement>('.hero-copy');
const caption = $<HTMLElement>('.portrait-caption');
const chapter = $<HTMLElement>('.chapter-copy');
const chapterTitle = $<HTMLElement>('#chapter-title');
const chapterKicker = $<HTMLElement>('#chapter-kicker');
const cue = $<HTMLElement>('.scroll-cue');
const reduced = false;
let scene: Awaited<ReturnType<typeof import('./cinematic').createCinematic>> | undefined;
let sceneFailed = false;
let progress = 0;
let targetProgress = 0;
let visible = true;
let frame = 0;
let lastTime = 0;
let dirty = true;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const segment = (p: number, a: number, b: number) => clamp((p - a) / (b - a));

function readScroll() {
  targetProgress = reduced || sceneFailed ? 0 : clamp(-journey.getBoundingClientRect().top / Math.max(1, journey.offsetHeight - stage.clientHeight));
  dirty = true; schedule();
}
function updateCopy(p: number) {
  const journeyProgress = p;
  const reveal = segment(p, .082, .22);
  const framing = reveal * reveal * (3 - 2 * reveal);
  stage.style.setProperty("--mobile-frame-height", `${62 + 38 * framing}%`);
  stage.style.setProperty("--mobile-frame-top", `${7 * (1 - framing)}%`);
  document.querySelectorAll<HTMLElement>('.mind-words span').forEach((word, i) => {
    const t = (p - (.57 + i * .095)) / .13;
    word.style.opacity = String(t > 0 && t < 1 ? Math.sin(t * Math.PI) * .78 : 0);
    word.style.transform = `perspective(800px) translateZ(${-160 + t * 420}px)`;
  });
  // Existing orbit / eye captions follow the first ten seconds of the 16s master.
  p *= 1.6;
  stage.style.setProperty('--outside-opacity', String(1 - segment(p, .68, .8)));
  stage.style.setProperty('--film-shade', String(1 - segment(p, .16, .28)));
  const openingPosition = innerWidth < 600 ? 72 : 65;
  stage.style.setProperty('--film-position', String(openingPosition + (50 - openingPosition) * segment(p, innerWidth < 600 ? .064 : .18, innerWidth < 600 ? .208 : .55)) + '% center');
  const heroFade = 1 - segment(p, .03, .13);
  hero.style.opacity = String(heroFade); hero.style.transform = `translateY(${-segment(p, .03, .13) * 28}px)`;
  hero.inert = heroFade < .05;
  caption.style.opacity = String(heroFade);
  cue.style.opacity = String(1 - segment(p, .03, .1));
  let title = '', kicker = '', opacity = 0, label = 'THE HUMAN', index = '01';
  if (p >= .15 && p < .48) { title = 'A different<br>perspective.'; kicker = '02 / BEYOND THE SURFACE'; opacity = segment(p, .15, .20) * (1 - segment(p, .41, .48)); label = 'THE TURN'; index = '02'; }
  else if (p >= .48 && p < .76) { title = 'Same brain.<br>Raw mind.'; kicker = '03 / THE REVEAL'; opacity = segment(p, .48, .56) * (1 - segment(p, .66, .76)); label = 'THE REVEAL'; index = '03'; }
  else if (p >= .76) { title = 'Go deeper.'; kicker = '04 / THROUGH THE MIND'; opacity = segment(p, .95, 1.05) * (1 - segment(p, 1.25, 1.4)); label = 'THE INSIDE'; index = '04'; }
  if (chapterTitle.innerHTML !== title) chapterTitle.innerHTML = title;
  chapterKicker.textContent = kicker; chapter.style.opacity = String(opacity);
  $<HTMLElement>('.rail-label').textContent = label;
  $<HTMLElement>('.rail-count').textContent = `${index} — 04`;
  $<HTMLElement>('.rail-track i').style.transform = `scaleY(${Math.max(.02, journeyProgress)})`;
  stage.style.setProperty('--journey-ui-opacity', String(1 - segment(journeyProgress, .84, .96)));
  stage.dataset.chapter = index;
}
function schedule(resetClock = true) {
  if (!frame && visible && !document.hidden) {
    // Start each burst from now: an idle tab must not jump through the orbit.
    if (resetClock) lastTime = performance.now();
    frame = requestAnimationFrame(animate);
  }
}
function animate(time: number) {
  frame = 0;
  const now = performance.now();
  const dt = Math.max(0, Math.min((now - lastTime) / 1000, .08)); lastTime = now;
  progress = clamp(progress + (targetProgress - progress) * (reduced ? 1 : 1 - Math.exp(-dt * 7)));
  if (Math.abs(targetProgress - progress) < .0001) progress = targetProgress;
  if (dirty || !reduced) { if (!scene) updateCopy(progress); scene?.render(progress, time / 1000, reduced); dirty = false; }
  if (progress !== targetProgress) schedule(false);
}
window.addEventListener('scroll', readScroll, { passive: true });
window.addEventListener('resize', readScroll);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastTime = performance.now(); dirty = true; schedule(); } });
new IntersectionObserver(entries => { visible = entries[0].isIntersecting; if (visible) { lastTime = performance.now(); dirty = true; schedule(); } }, { threshold: 0 }).observe(journey);
readScroll();

const film = $<HTMLVideoElement>('#intro-film');
const failScene = () => {
  sceneFailed = true; document.body.classList.add('no-webgl'); document.body.classList.remove('webgl-ready');
  $('#scene-status').textContent = 'Still experience · episodes are just below';
  readScroll();
};

import('./cinematic').then(async ({ createCinematic }) => {
  scene = await createCinematic(film, updateCopy);
  document.body.classList.add('webgl-ready'); $('#scene-status').textContent = ''; dirty = true; schedule();
}).catch(error => { console.error('The cinematic intro could not load:', error); failScene(); });

$('#year').textContent = String(new Date().getFullYear());
connectEpisodes();
connectArchives();
installDepthMotion(document);
document.querySelector<HTMLAnchorElement>('a[href="#erick-story"]')?.addEventListener('click', () => {
  document.querySelector<HTMLDetailsElement>('#erick-story details')!.open = true;
});
window.addEventListener('pagehide', () => { if (frame) cancelAnimationFrame(frame); });
window.addEventListener('pageshow', () => { frame = 0; dirty = true; schedule(); });




import('./raw-title').then(({ installRawTitle }) => installRawTitle(document.querySelector<HTMLElement>('.raw-title')!));
