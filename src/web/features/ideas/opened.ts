/**
 * Which Discover cards have been opened on this device (design 6.9): a new
 * recipe is read on its own site first, and only then does its card offer
 * Save. Kept in localStorage like the "who are you?" choice; if it is lost,
 * cards simply offer Open again.
 */
const KEY = 'crowd-pleasers.discover-opened';
/** New recipes are current for 30 days, so a short list is plenty. */
const KEEP = 200;

export function readOpened(): Set<string> {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function writeOpened(ids: Set<string>): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...ids].slice(-KEEP)));
  } catch {
    // Private mode or storage full: the card offers Open again next time.
  }
}
