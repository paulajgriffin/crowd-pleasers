/** One dish's section of the day rating sheet: photos and a row per person. */
import { useId, useState } from 'react';
import type { DaySheet, DaySheetCook, Person } from '../../../shared/types';
import { errorMessage } from '../../api';
import {
  Card,
  DishSectionHead,
  ErrorState,
  PhotoInput,
  PhotoThumbs,
  RaterList,
  RaterRow,
  SavedMark,
  StarsInput,
  TextArea,
  ToggleChip,
  useDebouncedCallback,
} from '../../ui';
import { feedbackOf, usePhotoSaves, useFeedbackSave, type SaveKey } from './saving';

export const sectionId = (cookId: string) => `cook-${cookId}`;

export function DishSection({
  sheet,
  cook,
  people,
  meId,
  saveKey,
}: {
  sheet: DaySheet;
  cook: DaySheetCook;
  /** Everyone, the current person first. */
  people: Person[];
  meId: string;
  saveKey: SaveKey;
}) {
  const headingId = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([meId]));
  const photos = usePhotoSaves({ date: sheet.date, cookId: cook.id, saveKey });
  const photoError = photos.add.error ?? photos.remove.error;

  const toggle = (personId: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) next.delete(personId);
      else next.add(personId);
      return next;
    });

  return (
    <section id={sectionId(cook.id)} className="rate-section" aria-labelledby={headingId}>
      <Card padded={false}>
        <DishSectionHead
          dish={cook.dish}
          headingId={headingId}
          actions={
            <PhotoInput
              label="Add photo"
              busy={photos.add.isPending}
              onPick={(file) => {
                photos.remove.reset();
                photos.add.mutate(file);
              }}
            />
          }
        />
        {(cook.photos.length > 0 || photoError) && (
          <div className="rate-section__photos">
            <PhotoThumbs
              photos={cook.photos}
              name={cook.dish.name}
              onRemove={(p) => {
                photos.add.reset();
                photos.remove.mutate(p);
              }}
            />
            {photoError && <ErrorState message={errorMessage(photoError)} />}
          </div>
        )}
        <RaterList>
          {people.map((person) => (
            <PersonRow
              key={person.id}
              sheet={sheet}
              cook={cook}
              person={person}
              isMe={person.id === meId}
              open={open.has(person.id)}
              onToggle={() => toggle(person.id)}
              saveKey={saveKey}
            />
          ))}
        </RaterList>
      </Card>
    </section>
  );
}

function PersonRow({
  sheet,
  cook,
  person,
  isMe,
  open,
  onToggle,
  saveKey,
}: {
  sheet: DaySheet;
  cook: DaySheetCook;
  person: Person;
  isMe: boolean;
  open: boolean;
  onToggle: () => void;
  saveKey: SaveKey;
}) {
  const current = feedbackOf(sheet, cook.id, person.id);
  const { save, state, error } = useFeedbackSave({
    date: sheet.date,
    cookId: cook.id,
    personId: person.id,
    saveKey,
  });
  const whose = `${person.name}'s`;

  return (
    <RaterRow
      name={person.name}
      note={isMe ? '(you)' : undefined}
      open={open}
      onToggle={onToggle}
      status={<SavedMark state={state} />}
      stars={
        <StarsInput
          value={current.stars}
          label={`${whose} rating for ${cook.dish.name}`}
          onChange={(stars) => save({ stars }, current)}
        />
      }
      error={error ? <ErrorState message={errorMessage(error)} /> : null}
    >
      <CommentField
        label={`${whose} comment on ${cook.dish.name}`}
        value={current.comment}
        onSave={(comment) => {
          if (comment !== current.comment) save({ comment }, current);
        }}
      />
      <div>
        <ToggleChip
          pressed={current.madeIt}
          icon="chef"
          onChange={(madeIt) => save({ madeIt }, current)}
        >
          I made it
        </ToggleChip>
      </div>
    </RaterRow>
  );
}

/**
 * A comment that saves after a short pause in typing and when it loses focus.
 * While the field has focus it keeps what is being typed; otherwise it follows
 * the saved value (so a failed save shows the old comment again).
 */
function CommentField({
  label,
  value,
  onSave,
}: {
  label: string;
  value: string;
  onSave: (comment: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (!focused) setDraft(value);
  }
  const debounced = useDebouncedCallback((text: string) => onSave(text.trim()), 800);

  return (
    <TextArea
      label={label}
      hideLabel
      rows={2}
      placeholder="Add a comment…"
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        setDraft(e.target.value);
        debounced.call(e.target.value);
      }}
      onBlur={() => {
        setFocused(false);
        debounced.flush();
      }}
    />
  );
}
