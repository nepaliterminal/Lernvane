export const siteUrl = "https://lernvane.krynolux.work/";

const publicFiles = new Set(["/robots.txt", "/sitemap.xml", "/og-image.png"]);

export function publicSeoAsset(pathname) {
  return publicFiles.has(pathname) ? "/workspace" + pathname : null;
}
