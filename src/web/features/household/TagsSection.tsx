/**
 * Design 6.7, Tags: the household's list of tags (design section 5, Tags),
 * read-only. Each tag opens a small dialog to rename or remove it; each group
 * has an Add button. A name already on the list is refused by the Api, and its
 * message is shown at the field.
 */
import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { TAG_GROUP_LABELS } from '../../../shared/tags';
import { TAG_NAME_MAX, type Tag, type TagGroup } from '../../../shared/types';
import { errorMessage, isApiError, queryKeys, useApi, useApiMutation } from '../../api';
import { Button, Dialog, ErrorState, Loading, Section, Stack, TextField } from '../../ui';
import { filterPath } from '../dishes/DishFilter';

/** Who gives a group's tags: the app when a dish is added, or someone by hand. */
function givenBy(tags: Tag[]): string {
  const byHand = tags.filter((t) => !t.auto).map((t) => t.name);
  if (tags.length === 0) return 'No tags.';
  if (byHand.length === 0) return 'The app gives these to a new dish.';
  if (byHand.length === tags.length) return 'Given by hand.';
  return `The app gives these to a new dish, except ${byHand.join(', ')}: by hand.`;
}

export function TagsSection() {
  const api = useApi();
  const list = useQuery({ queryKey: queryKeys.tags, queryFn: () => api.tags.list() });
  const [editing, setEditing] = useState<Tag | null>(null);
  const [addingTo, setAddingTo] = useState<TagGroup | null>(null);

  return (
    <Section title="Tags">
      <Stack gap={4}>
        <p className="cp-muted">
          Words on a dish to find it by, in six groups. A new dish gets some by itself; change a
          dish’s tags on its Edit page. Renaming or removing one here changes it on every dish.
        </p>
        {list.isPending ? (
          <Loading />
        ) : list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
        ) : (
          list.data.map(({ group, tags }) => (
            <div
              key={group}
              className="household__tag-group"
              role="group"
              aria-labelledby={`household-tags-${group}`}
            >
              <div>
                <span id={`household-tags-${group}`} className="cp-field__label">
                  {TAG_GROUP_LABELS[group]}
                </span>
                <p className="cp-muted">{givenBy(tags)}</p>
              </div>
              <div className="household__tags">
                {tags.map((tag) => (
                  <Button
                    key={tag.id}
                    size="sm"
                    aria-label={`Edit tag ${tag.name}`}
                    onClick={() => setEditing(tag)}
                  >
                    {tag.name}
                    {tag.dishCount > 0 && <span className="cp-muted"> {tag.dishCount}</span>}
                  </Button>
                ))}
                <Button
                  size="sm"
                  variant="quiet"
                  icon="plus"
                  aria-label={`Add a tag to ${TAG_GROUP_LABELS[group]}`}
                  onClick={() => setAddingTo(group)}
                >
                  Add
                </Button>
              </div>
            </div>
          ))
        )}
      </Stack>
      {addingTo && <AddTagDialog group={addingTo} onClose={() => setAddingTo(null)} />}
      {editing && <EditTagDialog key={editing.id} tag={editing} onClose={() => setEditing(null)} />}
    </Section>
  );
}

/** A name's own problem (empty, taken) belongs at the field; anything else under it. */
function nameProblem(error: unknown): string | null {
  return isApiError(error) && (error.code === 'conflict' || error.code === 'invalid')
    ? error.message
    : null;
}

/**
 * The words of the link to a tag's dishes. For a diet the list also shows the
 * dishes with a stricter one (design section 5, Tags, Diet), so it says how
 * many it finds, not how many have it.
 */
function dishesLink(tag: Tag): string {
  if (tag.foundCount !== tag.dishCount) {
    return tag.foundCount === 1
      ? 'See the dish it finds'
      : `See the ${tag.foundCount} dishes it finds`;
  }
  return tag.dishCount === 1
    ? 'See the dish that has it'
    : `See the ${tag.dishCount} dishes that have it`;
}

function AddTagDialog({ group, onClose }: { group: TagGroup; onClose: () => void }) {
  const api = useApi();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const add = useApiMutation({
    mutationFn: () => api.tags.create({ group, name }),
    onSuccess: onClose,
    onError: (e) => setNameError(nameProblem(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give the tag a name.');
      return;
    }
    add.mutate();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Add a tag to ${TAG_GROUP_LABELS[group]}`}
      footer={
        <>
          <Button variant="quiet" onClick={onClose} disabled={add.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="add-tag" variant="primary" busy={add.isPending}>
            Add
          </Button>
        </>
      }
    >
      <form id="add-tag" onSubmit={submit} noValidate>
        <Stack gap={4}>
          <TextField
            label="Name"
            autoFocus
            autoComplete="off"
            maxLength={TAG_NAME_MAX}
            value={name}
            error={nameError}
            hint="Given by hand, on a dish’s Edit page."
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
          />
          {add.isError && !nameError && <ErrorState message={errorMessage(add.error)} />}
        </Stack>
      </form>
    </Dialog>
  );
}

function EditTagDialog({ tag, onClose }: { tag: Tag; onClose: () => void }) {
  const api = useApi();
  const [name, setName] = useState(tag.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const save = useApiMutation({
    mutationFn: () => api.tags.rename(tag.id, { name }),
    onSuccess: onClose,
    onError: (e) => setNameError(nameProblem(e)),
  });
  const remove = useApiMutation({
    mutationFn: () => api.tags.remove(tag.id),
    onSuccess: onClose,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give the tag a name.');
      return;
    }
    save.mutate();
  };

  if (confirmingRemove) {
    const dishes =
      tag.dishCount === 0
        ? 'No dish has it.'
        : tag.dishCount === 1
          ? 'It comes off the 1 dish that has it.'
          : `It comes off the ${tag.dishCount} dishes that have it.`;
    return (
      <Dialog
        open
        onClose={onClose}
        title={`Remove the tag ${tag.name}?`}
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
            {dishes} This cannot be undone.
            {tag.auto && ' The app will stop giving it to new dishes.'}
          </p>
        )}
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Edit tag ${tag.name}`}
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
          <Button type="submit" form="edit-tag" variant="primary" busy={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="edit-tag" onSubmit={submit} noValidate>
        <Stack gap={4}>
          <TextField
            label="Name"
            autoComplete="off"
            maxLength={TAG_NAME_MAX}
            value={name}
            error={nameError}
            hint={
              tag.auto
                ? 'The app gives this tag to a new dish by itself, whatever it is called.'
                : 'Given by hand, on a dish’s Edit page.'
            }
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
          />
          {tag.foundCount > 0 && (
            <p>
              <Link to={filterPath({ tags: [tag.id] })}>{dishesLink(tag)}</Link>
            </p>
          )}
          {save.isError && !nameError && <ErrorState message={errorMessage(save.error)} />}
        </Stack>
      </form>
    </Dialog>
  );
}
