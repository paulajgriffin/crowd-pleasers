import { useCallback } from 'react';
import { useLocation, useNavigate, type Location } from 'react-router';
import { useIsWide } from '../ui';

/**
 * Go back to wherever the user came from, or to `fallback` when the page was
 * opened directly (a fresh tab or a shared link has no in-app history).
 */
export function useGoBack(fallback: string): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    if (location.key !== 'default') navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, location.key, fallback]);
}

/** History state on a link to the rating sheet: the page it was opened from. */
interface SheetState {
  background?: Location;
}

/**
 * Props for a link that opens the day rating sheet (design 6.2): on desktop it
 * opens as a modal over this page, which stays where it is underneath.
 */
export function useSheetLink(): { state: SheetState; preventScrollReset: true } {
  const location = useLocation();
  return { state: { background: location }, preventScrollReset: true };
}

/**
 * The page the rating sheet is drawn over, when it is a modal: on desktop,
 * opened from a page in the app. Otherwise (a phone, a fresh tab or a shared
 * link) the sheet is a page of its own and this is undefined.
 */
export function useSheetBackground(): Location | undefined {
  const location = useLocation();
  const isWide = useIsWide();
  const background = (location.state as SheetState | null)?.background;
  return isWide ? background : undefined;
}
