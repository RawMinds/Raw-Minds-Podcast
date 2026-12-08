import { sitePath } from './site-path';

/** Scroll-controlled film: serialize seeks so fast scrolling never queues stale frames. */
export async function createCinematic(video: HTMLVideoElement, onFrame: (progress: number) => void = () => {}, canvas = document.querySelector<HTMLCanvasElement>('#film-frame')!, signal?: AbortSignal) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Film canvas is unavailable');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  // Fully buffer the short film before scrubbing. Remote range seeks can remain
  // stuck at HAVE_METADATA in the embedded browser after the first seek.
  const source = video.dataset.source || video.getAttribute('src')!;
  video.dataset.source = source;
  const response = await fetch(source, { signal });
  if (!response.ok) throw new Error('Film download failed');
  const blob = await response.blob();
  signal?.throwIfAborted();
  const objectUrl = URL.createObjectURL(blob);
  const release = () => URL.revokeObjectURL(objectUrl);
  signal?.addEventListener('abort',release,{once:true});
  video.src = objectUrl;
  try { await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => finish(new Error('Film loading timed out')), 30000);
    function finish(error?: Error) {
      clearTimeout(timer);
      video.removeEventListener('loadeddata', loaded);
      video.removeEventListener('error', failed);
      signal?.removeEventListener('abort',aborted);
      error ? reject(error) : resolve();
    }
    const aborted = () => finish(new DOMException('Cancelled','AbortError'));
    signal?.addEventListener('abort',aborted,{once:true});
    const loaded = () => finish();
    const failed = () => finish(new Error('Film could not load'));
    video.addEventListener('loadeddata', loaded, { once: true });
    video.addEventListener('error', failed, { once: true });
    video.load();
  }); } catch(error) { release(); throw error; }
  signal?.throwIfAborted();
  const matteAtlas = new Image();
  matteAtlas.src = sitePath('media/character-matte-v3.png');
  try { await matteAtlas.decode(); signal?.throwIfAborted(); } catch(error) { release(); throw error; }
  let destination = 0;
  let disposed = false;
  canvas.width = video.videoWidth;
  const packed = video.dataset.matte === 'packed';
  canvas.height = packed ? video.videoHeight / 2 : video.videoHeight;
  const foreground = document.createElement('canvas');
  foreground.width = canvas.width; foreground.height = canvas.height;
  const foregroundContext = foreground.getContext('2d')!;
  const mask = document.createElement('canvas');
  mask.width = 640; mask.height = 360;
  const maskContext = mask.getContext('2d', { willReadFrequently: true })!;
  function paint() {
    if (disposed || video.seeking || video.readyState < 2) return;

    if (!packed) {
      context!.drawImage(video, 0, 0, canvas.width, canvas.height);
      return;
    }
    // Color and matte share one decoded frame, avoiding drift during reverse scrubs.
    foregroundContext.globalCompositeOperation = 'copy';
    foregroundContext.drawImage(video, 0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const matteFrame = Math.min(191, Math.round(video.currentTime * 24));
    maskContext.globalCompositeOperation = 'copy';
    if (video.currentTime < 8) {
      maskContext.drawImage(matteAtlas, (matteFrame % 16) * 320, Math.floor(matteFrame / 16) * 180, 320, 180, 0, 0, mask.width, mask.height);
    } else {
      maskContext.fillStyle = '#fff'; maskContext.fillRect(0, 0, mask.width, mask.height);
    }
    const pixels = maskContext.getImageData(0, 0, mask.width, mask.height);
    for (let i = 0; i < pixels.data.length; i += 4) pixels.data[i + 3] = pixels.data[i];
    maskContext.putImageData(pixels, 0, 0);
    foregroundContext.globalCompositeOperation = 'destination-in';
    foregroundContext.drawImage(mask, 0, 0, canvas.width, canvas.height);
    context!.globalCompositeOperation = 'copy';
    context!.drawImage(foreground, 0, 0);
    onFrame(video.currentTime / Math.max(.01, video.duration - .05));
  }
  paint();
  function seek() {
    if (disposed || video.seeking || Math.abs(video.currentTime - destination) < 1 / 30) return;
    video.currentTime = destination;
  }
  function onSeeked() { paint(); seek(); }
  const dataReady = () => { if (!disposed) { paint(); seek(); } };
  video.addEventListener('loadeddata',dataReady);
  video.addEventListener('canplay',dataReady);
  video.addEventListener('seeked', onSeeked);
  window.addEventListener('resize', paint);
  const restore = () => { if (!document.hidden) paint(); };
  document.addEventListener('visibilitychange', restore);
  return {
    render(progress: number, _time: number, reduced: boolean) {
      const p = Math.max(0, Math.min(1, progress));
      const filmProgress = p <= .38 ? p / .38 * .5 : .5 + (p - .38) / .62 * .5;
      destination = reduced ? 0 : filmProgress * Math.max(0, video.duration - .05);
      seek();
    },
    dispose() {
      disposed = true;
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('loadeddata',dataReady);
      video.removeEventListener('canplay',dataReady);
      signal?.removeEventListener('abort',release);release();
      window.removeEventListener('resize', paint);
      document.removeEventListener('visibilitychange', restore);
      video.pause();
    },
  };
}
