/** Design 6.8: a full-screen list of household members as large buttons. */
import { useState } from 'react';
import type { Person } from '../../shared/types';
import { errorMessage, useApi, useApiMutation } from '../api';
import { Button, ErrorState, Initial, Stack, TextField } from '../ui';
import './app.css';

export function WhoAreYou({
  people,
  currentId,
  onChoose,
  onCancel,
}: {
  people: Person[];
  currentId: string | null;
  onChoose: (personId: string) => void;
  /** Present when someone is already chosen and this was opened from the chip. */
  onCancel?: () => void;
}) {
  const api = useApi();
  const [name, setName] = useState('');
  const addSelf = useApiMutation({
    mutationFn: (n: string) => api.people.create({ name: n }),
    onSuccess: (person) => onChoose(person.id),
  });

  return (
    <main className="app-who">
      <div className="app-who__inner">
        <p className="app-who__brand">Crowd Pleasers</p>
        <h1 className="app-who__title">Who are you?</h1>
        {people.length > 0 ? (
          <ul className="app-who__list">
            {people.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="app-who__person"
                  aria-current={p.id === currentId || undefined}
                  onClick={() => onChoose(p.id)}
                >
                  <Initial name={p.name} size="lg" />
                  <span>{p.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) addSelf.mutate(name.trim());
            }}
          >
            <Stack gap={3}>
              <p className="app-who__lede">Nobody is set up yet. Add yourself to get started.</p>
              <TextField
                label="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                autoComplete="given-name"
              />
              {addSelf.isError && <ErrorState message={errorMessage(addSelf.error)} />}
              <Button
                type="submit"
                variant="primary"
                size="lg"
                block
                busy={addSelf.isPending}
                disabled={!name.trim()}
              >
                Add yourself
              </Button>
            </Stack>
          </form>
        )}
        {onCancel && (
          <Button variant="quiet" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </main>
  );
}
