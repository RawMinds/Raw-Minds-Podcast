export function sitePath(path: string): string {
  const url = new URL(path.replace(/^\/+/, ''), document.baseURI);
  return url.pathname + url.search + url.hash;
}
