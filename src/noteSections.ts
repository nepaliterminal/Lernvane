export function noteSections(body: string) {
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n(?:[^\S\n]*\n)+/u)
    .filter((section) => section.trim());
}
