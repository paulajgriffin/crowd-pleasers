/**
 * The "…" menu on a cook: Move to another day, Remove (design 6.1, 6.3, 7).
 * Shared by the Plan cards and the dish page's cooks. Owned by the orchestrator.
 */
import { useState } from 'react';
import { formatMonthDay } from '../../../shared/dates';
import { removeCookWarning } from '../../../shared/rules';
import type { CookStats, IsoDate } from '../../../shared/types';
import { errorMessage, useApi, useApiMutation } from '../../api';
import { Button, ConfirmDialog, DateField, Dialog, ErrorState, Menu } from '../../ui';

export interface CookMenuTarget {
  id: string;
  date: IsoDate;
  dish: { name: string };
  stats: CookStats;
}

export function CookMenu({
  cook,
  tone,
  onRemoved,
  onMoved,
}: {
  cook: CookMenuTarget;
  /** `onphoto` when the button sits over a photo. */
  tone?: 'plain' | 'onphoto';
  /** Called after removal (e.g. leave a page that showed this cook). */
  onRemoved?: () => void;
  onMoved?: (date: IsoDate) => void;
}) {
  const api = useApi();
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(cook.date);
  const [confirming, setConfirming] = useState(false);
  const warning = removeCookWarning(cook.stats);

  const move = useApiMutation({
    mutationFn: (to: IsoDate) => api.cooks.move(cook.id, { date: to }),
    onSuccess: (card) => {
      setMoving(false);
      onMoved?.(card.date);
    },
  });
  const remove = useApiMutation({
    mutationFn: () => api.cooks.remove(cook.id),
    onSuccess: () => {
      setConfirming(false);
      onRemoved?.();
    },
    // A removal that needed no confirmation has nowhere to show its error: open the dialog.
    onError: () => setConfirming(true),
  });

  return (
    <>
      <Menu
        tone={tone}
        label={`Actions for ${cook.dish.name}`}
        items={[
          {
            label: 'Move to another day',
            icon: 'calendar',
            onSelect: () => {
              move.reset();
              setDate(cook.date);
              setMoving(true);
            },
          },
          {
            label: 'Remove',
            icon: 'trash',
            danger: true,
            onSelect: () => {
              remove.reset();
              if (warning) setConfirming(true);
              else remove.mutate();
            },
          },
        ]}
      />
      <Dialog
        open={moving}
        onClose={() => setMoving(false)}
        title={`Move ${cook.dish.name}`}
        footer={
          <>
            <Button variant="quiet" onClick={() => setMoving(false)} disabled={move.isPending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              busy={move.isPending}
              disabled={!date || date === cook.date}
              onClick={() => move.mutate(date)}
            >
              Move
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (date && date !== cook.date) move.mutate(date);
          }}
        >
          <DateField
            label={`From ${formatMonthDay(cook.date)} to`}
            value={date}
            required
            onChange={(e) => setDate(e.target.value)}
            error={move.isError ? errorMessage(move.error) : null}
          />
        </form>
      </Dialog>
      <ConfirmDialog
        open={confirming}
        title={`Remove ${cook.dish.name} from ${formatMonthDay(cook.date)}?`}
        message={
          <>
            {warning}
            {remove.isError && <ErrorState message={errorMessage(remove.error)} />}
          </>
        }
        confirmLabel="Remove"
        danger
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
