/** Links typed, pasted or shared into the dish form (design 6.6). */

/** An http(s) address with a dotted host name: worth asking the server to preview. */
export function isWebLink(value: string): boolean {
  try {
    const u = new URL(value);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

/**
 * The link shared to `/dishes/new?link=` (design 6.6, From the share sheet). Some
 * apps share "Look at this: https://…", so the first web address in it is used.
 */
export function sharedLink(shared: string | null): string {
  const match = shared?.match(/https?:\/\/[^\s<>"]+/i)?.[0];
  return match && isWebLink(match) ? match : '';
}
