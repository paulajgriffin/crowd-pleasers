/**
 * Saving on the day rating sheet (design 6.2): every star, comment, tick and
 * photo saves on its own, straight away, with no Save button.
 *
 * The sheet updates its own cached copy optimistically and does not refetch
 * after each save (`invalidate: false`), so taps stay instant. Everything is
 * refreshed when the sheet is left (see DaySheetPage). Each save also marks
 * the other screens' data stale without refetching it, so a save that lands
 * after leaving the sheet (a comment flushed on the way out) still shows up.
 */
import { useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { DaySheet, FeedbackPatch, Photo } from '../../../shared/types';
import { queryKeys, useApi, useApiMutation, type StoredFeedback } from '../../api';
import type { SaveState } from '../../ui';

export type FeedbackFields = Omit<StoredFeedback, 'personId'>;

export const EMPTY_FEEDBACK: FeedbackFields = { stars: null, comment: '', madeIt: false };

/** A mutation key per visit to the sheet, so the header's mark only reflects this visit. */
export type SaveKey = readonly ['rate', string, string];

export function feedbackOf(sheet: DaySheet, cookId: string, personId: string): FeedbackFields {
  const row = sheet.cooks
    .find((c) => c.id === cookId)
    ?.feedback.find((f) => f.personId === personId);
  return row ? { stars: row.stars, comment: row.comment, madeIt: row.madeIt } : EMPTY_FEEDBACK;
}

function applyPatch(fields: FeedbackFields, patch: FeedbackPatch): FeedbackFields {
  return {
    stars: patch.stars !== undefined ? patch.stars : fields.stars,
    comment: patch.comment !== undefined ? patch.comment : fields.comment,
    madeIt: patch.madeIt !== undefined ? patch.madeIt : fields.madeIt,
  };
}

function withFeedback(
  sheet: DaySheet,
  cookId: string,
  personId: string,
  patch: FeedbackPatch,
): DaySheet {
  return {
    ...sheet,
    cooks: sheet.cooks.map((c) => {
      if (c.id !== cookId) return c;
      const exists = c.feedback.some((f) => f.personId === personId);
      const feedback = exists
        ? c.feedback.map((f) => (f.personId === personId ? { ...f, ...applyPatch(f, patch) } : f))
        : [...c.feedback, { personId, ...applyPatch(EMPTY_FEEDBACK, patch) }];
      return { ...c, feedback };
    }),
  };
}

function withPhotos(sheet: DaySheet, cookId: string, change: (photos: Photo[]) => Photo[]) {
  return {
    ...sheet,
    cooks: sheet.cooks.map((c) => (c.id === cookId ? { ...c, photos: change(c.photos) } : c)),
  };
}

/** Mark what other screens show as stale; only screens on view refetch. */
function markOthersStale(queryClient: QueryClient) {
  return queryClient.invalidateQueries({
    predicate: (q) => ['plan', 'cook', 'dish', 'dishes'].includes(String(q.queryKey[0])),
  });
}

/** "Saved" for a couple of seconds after a save, then nothing. */
function useFlash(ms = 2000) {
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const flash = () => {
    if (timer.current) clearTimeout(timer.current);
    setOn(true);
    timer.current = setTimeout(() => setOn(false), ms);
  };
  return [on, flash] as const;
}

/**
 * Save one person's feedback on one cook. Saves for the same row run one at
 * a time, in order, and the last one to finish decides what the row shows:
 * - a save that works shows what the server stored;
 * - a save that fails puts the row back to what the server last stored, and
 *   reloads the sheet unless other saves on it are still going (a reload
 *   could land on top of them).
 * A save that finishes while a later one for the row is still waiting
 * changes nothing on screen, so the later tap keeps showing.
 */
export function useFeedbackSave({
  date,
  cookId,
  personId,
  saveKey,
}: {
  date: string;
  cookId: string;
  personId: string;
  saveKey: SaveKey;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const dayKey = queryKeys.day(date);
  const [flashing, flash] = useFlash();
  const scopeId = `feedback:${cookId}:${personId}`;
  /** What the server last stored for this row; null until the first save. */
  const confirmed = useRef<FeedbackFields | null>(null);

  // A mutation counts as pending until its callbacks have run, so these
  // include the save asking: more than 1 means something else is still going.
  const pendingForRow = () =>
    queryClient.isMutating({ predicate: (m) => m.options.scope?.id === scopeId });
  const pendingOnSheet = () => queryClient.isMutating({ mutationKey: saveKey, exact: true });
  const showRow = (fields: FeedbackFields) =>
    queryClient.setQueryData<DaySheet>(
      dayKey,
      (s) => s && withFeedback(s, cookId, personId, fields),
    );

  const mutation = useApiMutation<StoredFeedback | null, FeedbackPatch>({
    invalidate: false,
    mutationKey: saveKey,
    scope: { id: scopeId },
    mutationFn: (patch) => api.feedback.set(cookId, personId, patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: dayKey });
      queryClient.setQueryData<DaySheet>(
        dayKey,
        (s) => s && withFeedback(s, cookId, personId, patch),
      );
    },
    onSuccess: (stored) => {
      // The server answers null when the emptied row was deleted.
      confirmed.current = stored
        ? { stars: stored.stars, comment: stored.comment, madeIt: stored.madeIt }
        : EMPTY_FEEDBACK;
      if (pendingForRow() <= 1) showRow(confirmed.current);
    },
    onError: () => {
      if (pendingForRow() > 1) return;
      if (confirmed.current) showRow(confirmed.current);
      if (pendingOnSheet() <= 1) {
        void queryClient.invalidateQueries({ queryKey: dayKey });
        // The reload is the truth from now on; the next save starts from it.
        confirmed.current = null;
      }
    },
    onSettled: () => markOthersStale(queryClient),
  });

  const save = (patch: FeedbackPatch, previous: FeedbackFields) => {
    // The first save on a row starts from what the sheet loaded.
    confirmed.current ??= previous;
    mutation.mutate(patch, { onSuccess: () => flash() });
  };

  const state: SaveState = mutation.isPending
    ? 'saving'
    : mutation.isError
      ? 'error'
      : flashing
        ? 'saved'
        : 'idle';

  return { save, state, error: mutation.isError ? mutation.error : null };
}

/** Add and remove a cook's photos from the sheet. */
export function usePhotoSaves({
  date,
  cookId,
  saveKey,
}: {
  date: string;
  cookId: string;
  saveKey: SaveKey;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const dayKey = queryKeys.day(date);

  const add = useApiMutation<Photo, Blob>({
    invalidate: false,
    mutationKey: saveKey,
    mutationFn: (file) => api.photos.addToCook(cookId, file),
    onSuccess: (photo) => {
      queryClient.setQueryData<DaySheet>(
        dayKey,
        (s) => s && withPhotos(s, cookId, (photos) => [...photos, photo]),
      );
    },
    onSettled: () => markOthersStale(queryClient),
  });

  const remove = useApiMutation<void, Photo>({
    invalidate: false,
    mutationKey: saveKey,
    mutationFn: (photo) => api.photos.remove(photo.id),
    onMutate: async (photo) => {
      await queryClient.cancelQueries({ queryKey: dayKey });
      queryClient.setQueryData<DaySheet>(
        dayKey,
        (s) => s && withPhotos(s, cookId, (photos) => photos.filter((p) => p.id !== photo.id)),
      );
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: dayKey });
    },
    onSettled: () => markOthersStale(queryClient),
  });

  return { add, remove };
}
