/**
 * The "…" menu on a day note (design 6.1): Move to another day, Edit, Remove.
 * Move works like a dish's, with a date picker; a day that already has a note
 * refuses it (section 7). Remove needs no confirmation.
 */
import { useState } from 'react';
import { formatMonthDay } from '../../../shared/dates';
import type { IsoDate } from '../../../shared/types';
import { errorMessage, useApi, useApiMutation } from '../../api';
import { Button, DateField, Dialog, ErrorState, Menu } from '../../ui';

export function NoteMenu({
  date,
  text,
  dayLabel,
  onEdit,
}: {
  date: IsoDate;
  text: string;
  dayLabel: string;
  onEdit: () => void;
}) {
  const api = useApi();
  const [moving, setMoving] = useState(false);
  const [target, setTarget] = useState(date);

  const move = useApiMutation({
    mutationFn: (to: IsoDate) => api.days.moveNote(date, { date: to }),
    onSuccess: () => setMoving(false),
  });
  const remove = useApiMutation({ mutationFn: () => api.days.removeNote(date) });

  return (
    <>
      <Menu
        label={`Actions for the note on ${dayLabel}`}
        items={[
          {
            label: 'Move to another day',
            icon: 'calendar',
            onSelect: () => {
              move.reset();
              setTarget(date);
              setMoving(true);
            },
          },
          { label: 'Edit', icon: 'edit', onSelect: onEdit },
          {
            label: 'Remove',
            icon: 'trash',
            danger: true,
            onSelect: () => {
              remove.reset();
              remove.mutate();
            },
          },
        ]}
      />
      {remove.isError && <ErrorState message={errorMessage(remove.error)} />}
      <Dialog
        open={moving}
        onClose={() => setMoving(false)}
        title={`Move “${text}”`}
        footer={
          <>
            <Button variant="quiet" onClick={() => setMoving(false)} disabled={move.isPending}>
              Cancel
            </Button>
            <Button
              variant="primary"
              busy={move.isPending}
              disabled={!target || target === date}
              onClick={() => move.mutate(target)}
            >
              Move
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (target && target !== date) move.mutate(target);
          }}
        >
          <DateField
            label={`From ${formatMonthDay(date)} to`}
            value={target}
            required
            onChange={(e) => setTarget(e.target.value)}
            error={move.isError ? errorMessage(move.error) : null}
          />
        </form>
      </Dialog>
    </>
  );
}
