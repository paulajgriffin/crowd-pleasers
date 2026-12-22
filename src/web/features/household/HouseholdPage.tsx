/**
 * Design 6.7: the household, read-only, with an Edit button per person.
 * Removing someone who has left feedback is refused by the Api; its message
 * is shown as is. Under the people, the household's tags, its calendar link,
 * the browser bookmark (on a computer), then settings stored on this device.
 */
import { useState, type FormEvent } from 'react';
import type { Person } from '../../../shared/types';
import { errorMessage, useApi, useApiMutation } from '../../api';
import { useShowFoodDays, useShowHolidays } from '../../app/preferences';
import { useSession } from '../../app/session';
import { useUsage } from '../../app/usage';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  Initial,
  PageHeader,
  Pill,
  Section,
  Stack,
  TextArea,
  TextField,
  ToggleChip,
  useIsWide,
} from '../../ui';
import { BookmarkSection } from './BookmarkSection';
import { CalendarSection } from './CalendarSection';
import { TagsSection } from './TagsSection';
import './household.css';

export function HouseholdPage() {
  const { people, me } = useSession();
  const [editing, setEditing] = useState<Person | null>(null);
  const [adding, setAdding] = useState(false);
  const [showHolidays, setShowHolidays] = useShowHolidays();
  const [showFoodDays, setShowFoodDays] = useShowFoodDays();
  const { track } = useUsage();
  const wide = useIsWide();

  return (
    <div className="household">
      <PageHeader
        title="Household"
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add person
          </Button>
        }
      />
      <p className="household__lede cp-muted">
        Everyone who rates. Notes are for likes, dislikes and allergies, so whoever plans can check.
      </p>

      {people.length === 0 ? (
        <EmptyState icon="users" title="No one here yet" />
      ) : (
        <ul className="household__list">
          {people.map((p) => (
            <li key={p.id}>
              <Card>
                <div className="household__person">
                  <Initial name={p.name} size="lg" />
                  <div className="household__text">
                    <div className="household__name-row">
                      <h2 className="household__name">{p.name}</h2>
                      {p.id === me.id && <Pill tone="soft">You</Pill>}
                    </div>
                    {p.notes.trim() ? (
                      <p className="cp-prose">{p.notes}</p>
                    ) : (
                      <p className="cp-muted">No notes</p>
                    )}
                  </div>
                  <div className="household__edit">
                    <Button
                      size="sm"
                      icon="edit"
                      aria-label={`Edit ${p.name}`}
                      onClick={() => setEditing(p)}
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <div className="household__tags-section">
        <TagsSection />
      </div>

      <div className="household__calendar">
        <CalendarSection />
      </div>

      {/* A computer's bookmarks bar: nothing to drag it to on a phone. */}
      {wide && (
        <div className="household__bookmark">
          <BookmarkSection />
        </div>
      )}

      <div className="household__device">
        <Section title="On this device">
          <Stack gap={4}>
            <Stack gap={2}>
              <div>
                <ToggleChip
                  pressed={showHolidays}
                  onChange={(on) => {
                    track('setting_switched', {}, { setting: 'holidays', on });
                    setShowHolidays(on);
                  }}
                >
                  Show holidays
                </ToggleChip>
              </div>
              <p className="cp-muted">Thanksgiving, Halloween and other US holidays on the Plan.</p>
            </Stack>
            <Stack gap={2}>
              <div>
                <ToggleChip
                  pressed={showFoodDays}
                  onChange={(on) => {
                    track('setting_switched', {}, { setting: 'food_days', on });
                    setShowFoodDays(on);
                  }}
                >
                  Show food days
                </ToggleChip>
              </div>
              <p className="cp-muted">🍕 Pizza Day, 🌮 Taco Day and more on the Plan.</p>
            </Stack>
          </Stack>
        </Section>
      </div>

      {adding && <AddPersonDialog onClose={() => setAdding(false)} />}
      {editing && (
        <EditPersonDialog
          key={editing.id}
          person={editing}
          isMe={editing.id === me.id}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function AddPersonDialog({ onClose }: { onClose: () => void }) {
  const api = useApi();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const add = useApiMutation({
    mutationFn: () => api.people.create({ name, notes }),
    onSuccess: onClose,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give them a name.');
      return;
    }
    add.mutate();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add person"
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={add.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="add-person" variant="primary" busy={add.isPending}>
            Add
          </Button>
        </>
      }
    >
      <form id="add-person" onSubmit={submit} noValidate>
        <Stack gap={4}>
          <TextField
            label="Name"
            autoFocus
            autoComplete="off"
            value={name}
            error={nameError}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
          />
          <TextArea
            label="Notes (optional)"
            rows={3}
            placeholder="Likes, dislikes, allergies"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          {add.isError && <ErrorState message={errorMessage(add.error)} />}
        </Stack>
      </form>
    </Dialog>
  );
}

function EditPersonDialog({
  person,
  isMe,
  onClose,
}: {
  person: Person;
  isMe: boolean;
  onClose: () => void;
}) {
  const api = useApi();
  const [name, setName] = useState(person.name);
  const [notes, setNotes] = useState(person.notes);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const save = useApiMutation({
    mutationFn: () => api.people.update(person.id, { name, notes }),
    onSuccess: onClose,
  });
  const remove = useApiMutation({
    mutationFn: () => api.people.remove(person.id),
    onSuccess: onClose,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give them a name.');
      return;
    }
    save.mutate();
  };

  if (confirmingRemove) {
    return (
      <Dialog
        open
        onClose={onClose}
        title={`Remove ${person.name}?`}
        footer={
          remove.isError ? (
            <Button variant="primary" onClick={() => setConfirmingRemove(false)}>
              Back
            </Button>
          ) : (
            <>
              <Button
                variant="quiet"
                onClick={() => setConfirmingRemove(false)}
                disabled={remove.isPending}
              >
                Keep
              </Button>
              <Button variant="danger" busy={remove.isPending} onClick={() => remove.mutate()}>
                Remove
              </Button>
            </>
          )
        }
      >
        {remove.isError ? (
          <ErrorState message={errorMessage(remove.error)} />
        ) : (
          <p>
            {person.name} will no longer appear on rating sheets.
            {isMe && ' This device will ask who you are again.'}
          </p>
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Edit ${person.name}`}
      footer={
        <>
          <Button
            variant="quiet"
            icon="trash"
            className="household__remove"
            onClick={() => {
              remove.reset();
              setConfirmingRemove(true);
            }}
            disabled={save.isPending}
          >
            Remove
          </Button>
          <Button variant="quiet" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="edit-person" variant="primary" busy={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="edit-person" onSubmit={submit} noValidate>
        <Stack gap={4}>
          <TextField
            label="Name"
            autoComplete="off"
            value={name}
            error={nameError}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
          />
          <TextArea
            label="Notes"
            rows={4}
            placeholder="Likes, dislikes, allergies"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          {save.isError && <ErrorState message={errorMessage(save.error)} />}
        </Stack>
      </form>
    </Dialog>
  );
}
