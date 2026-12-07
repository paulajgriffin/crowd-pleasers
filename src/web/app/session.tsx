/**
 * Who is using this device, and the household basics every screen needs.
 *
 * There is no login (design section 4). The chosen person is stored on the
 * device. The choice only affects presentation: whose row is first on the
 * rating sheet, and Rate vs Edit. Since 2026-12-07 every request also names
 * the chosen person, so that the usage log can note who entered a change
 * (design section 5, Usage log); the server does nothing else with it.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Bootstrap, HouseholdRow, IsoDate, Person } from '../../shared/types';
import { queryKeys, useApi, errorMessage } from '../api';
import { setUsageContext } from '../api/usage-context';
import { ErrorState, Loading } from '../ui';
import { track } from './usage';
import { WhoAreYou } from './WhoAreYou';

const STORAGE_KEY = 'crowd-pleasers.person';

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStored(id: string | null) {
  try {
    if (id) window.localStorage.setItem(STORAGE_KEY, id);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: the choice lasts for this page only.
  }
}

export interface Session {
  household: HouseholdRow;
  /** Today in the household time zone, from the server. Never use the device clock. */
  today: IsoDate;
  /** Household members in household order. */
  people: Person[];
  /** The person using this device. */
  me: Person;
  /** Reopen "Who are you?". */
  changePerson: () => void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside <SessionProvider>.');
  return s;
}

export function useBootstrap() {
  const api = useApi();
  return useQuery<Bootstrap>({ queryKey: queryKeys.bootstrap, queryFn: () => api.bootstrap() });
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const bootstrap = useBootstrap();
  const [personId, setPersonId] = useState<string | null>(() => {
    // Named on the requests from the first one on.
    const stored = readStored();
    setUsageContext({ person: stored });
    return stored;
  });
  const [picking, setPicking] = useState(false);

  const choose = useCallback((id: string) => {
    writeStored(id);
    setPersonId(id);
    setPicking(false);
    // Each choice of name is an event: more than one on a device marks it as shared.
    setUsageContext({ person: id });
    track('person_picked', { subjectPersonId: id }, {});
  }, []);

  const data = bootstrap.data;
  const me = data?.people.find((p) => p.id === personId) ?? null;
  // A stored person who no longer exists is no one, until someone is picked.
  const loaded = data !== undefined;
  const myId = me?.id ?? null;
  useEffect(() => {
    if (loaded) setUsageContext({ person: myId });
  }, [loaded, myId]);

  const session = useMemo<Session | null>(
    () =>
      data && me
        ? {
            household: data.household,
            today: data.today,
            people: data.people,
            me,
            changePerson: () => setPicking(true),
          }
        : null,
    [data, me],
  );

  // Once loaded, the app stays up if a later refresh fails (the wifi drops while
  // cooking, design 6.12): each screen says what it could not load.
  if (!data) {
    if (bootstrap.isPending) return <Loading />;
    return (
      <div style={{ padding: 16 }}>
        <ErrorState message={errorMessage(bootstrap.error)} onRetry={() => bootstrap.refetch()} />
      </div>
    );
  }
  if (!session || picking) {
    return (
      <WhoAreYou
        people={data.people}
        currentId={me?.id ?? null}
        onChoose={choose}
        onCancel={session ? () => setPicking(false) : undefined}
      />
    );
  }
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
