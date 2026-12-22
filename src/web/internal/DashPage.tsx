/**
 * /internal/dash — the usage dashboards (design 6.13). An internal page: for
 * whoever runs the app, not the household as users, so it sits outside the
 * app's chrome and "who are you?", reports nothing to the usage log, and is
 * free of the brand book and the kit rule. Plain tables and bars.
 */
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { DASH_DEFAULT_DAYS, DashDays, type DashView, type Tally } from '../../shared/dash';
import { queryKeys, useApi } from '../api';
import './dash.css';

const PERIODS: { days: DashDays; label: string }[] = [
  { days: '7', label: '7 days' },
  { days: '30', label: '30 days' },
  { days: '90', label: '90 days' },
  { days: 'all', label: 'Everything' },
];

const LABELS: Record<string, string> = {
  // Layouts
  phone: 'Phone layout',
  desktop: 'Desktop layout',
  none: 'Not said',
  // Rating lag
  '0': 'On the day',
  '1': 'Next day',
  '2-6': '2–6 days later',
  '7+': 'A week or more later',
  // Sources
  box_add: 'Recipe box: Add',
  box_drag: 'Recipe box: dragged',
  search_result: 'Plan search result',
  new_dish: '“Add as a new dish”',
  'ideas_card:most-loved': 'Ideas: Most-loved',
  'ideas_card:try-something-new': 'Ideas: Try something new',
  'ideas_card:bring-it-back': 'Ideas: Bring it back',
  'ideas_card:heavy-rotation': 'Ideas: Your heavy rotation',
  // Suggestion reasons
  never: 'Never had',
  shares: 'Shares a fresh food',
  rested: 'Liked and rested',
  // Lead
  past: 'Already past',
  '1-2': '1–2 days ahead',
  '3-6': '3–6 days ahead',
  // New dishes
  discover: 'From Discover (removed)',
  link_recipe: 'Link with a recipe',
  link_only: 'Link, no recipe',
  no_link: 'No link',
};

const LEAD_LABELS: Record<string, string> = { '0': 'Same day', '7+': 'A week or more ahead' };

function label(key: string, extra: Record<string, string> = {}): string {
  if (extra[key]) return extra[key];
  if (LABELS[key]) return LABELS[key];
  if (key.startsWith('not_reported:')) return `Not reported (from ${key.slice(13)})`;
  return key;
}

const pct = (n: number, of: number) => (of === 0 ? '–' : `${Math.round((n / of) * 100)}%`);

function Bars({ tally, labels }: { tally: Tally; labels?: Record<string, string> }) {
  const total = tally.reduce((s, t) => s + t.count, 0);
  const max = Math.max(1, ...tally.map((t) => t.count));
  if (total === 0) return <p className="dash-none">Nothing in this period.</p>;
  return (
    <table className="dash-bars">
      <tbody>
        {tally.map((t) => (
          <tr key={t.key}>
            <th scope="row">{label(t.key, labels)}</th>
            <td className="dash-bar-cell">
              {t.count > 0 && (
                <span className="dash-bar" style={{ width: `${(t.count / max) * 100}%` }} />
              )}
            </td>
            <td className="dash-num">{t.count}</td>
            <td className="dash-num dash-dim">{pct(t.count, total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div className="dash-panel">
      <h3>{title}</h3>
      {note && <p className="dash-note">{note}</p>}
      {children}
    </div>
  );
}

function Figure({ value, caption }: { value: ReactNode; caption: string }) {
  return (
    <div className="dash-figure">
      <div className="dash-figure-value">{value}</div>
      <div className="dash-figure-caption">{caption}</div>
    </div>
  );
}

export function DashPage() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const parsed = DashDays.safeParse(params.get('days'));
  const days = parsed.success ? parsed.data : DASH_DEFAULT_DAYS;
  const query = useQuery({
    queryKey: queryKeys.dash(days),
    queryFn: () => api.internal.dash(days),
  });

  return (
    <div className="dash">
      <header className="dash-header">
        <div>
          <p className="dash-kicker">Internal</p>
          <h1>Usage dashboards</h1>
        </div>
        <nav className="dash-periods" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.days}
              type="button"
              aria-pressed={p.days === days}
              onClick={() => setParams(p.days === DASH_DEFAULT_DAYS ? {} : { days: p.days })}
            >
              {p.label}
            </button>
          ))}
        </nav>
      </header>
      {query.isPending ? (
        <p className="dash-none">Loading…</p>
      ) : query.isError ? (
        <p className="dash-error">Could not load the dashboards: {query.error.message}</p>
      ) : (
        <Dashboards dash={query.data} />
      )}
    </div>
  );
}

function Dashboards({ dash }: { dash: DashView }) {
  const name = (id: string | null) =>
    id == null ? 'No one picked' : (dash.people.find((p) => p.id === id)?.name ?? 'Removed person');
  return (
    <>
      <p className="dash-meta">
        {dash.from ? `${dash.from} to ${dash.today}` : `Everything to ${dash.today}`} ·{' '}
        {dash.eventCount} events in the usage log
        {dash.logSince ? ` · log kept since ${dash.logSince}` : ' · the log is empty'}
      </p>

      <RatingSection dash={dash} name={name} />
      <PlanningSection dash={dash} />
      <RecipesSection dash={dash} />
      <FrictionSection dash={dash} />
    </>
  );
}

type Name = (id: string | null) => string;

function RatingSection({ dash, name }: { dash: DashView; name: Name }) {
  const r = dash.rating;
  const dinners = r.weeks.reduce((s, w) => s + w.dinners, 0);
  const rated = r.weeks.reduce((s, w) => s + w.rated, 0);
  const forOthers = r.enteredBy
    .filter((e) => e.by != null && e.by !== e.whose)
    .reduce((s, e) => s + e.count, 0);
  const allEntered = r.enteredBy.reduce((s, e) => s + e.count, 0);
  return (
    <section className="dash-section">
      <h2>1. Rating tonight</h2>
      <div className="dash-figures">
        <Figure value={pct(rated, dinners)} caption={`of ${dinners} past dinners got stars`} />
        <Figure
          value={r.sittings.medianMinutes == null ? '–' : `${r.sittings.medianMinutes} min`}
          caption={`median rating sitting (${r.sittings.count} sittings)`}
        />
        <Figure
          value={pct(forOthers, allEntered)}
          caption="of rating changes entered for someone else"
        />
        <Figure value={r.unrated.length} caption="days in the last 14 with no stars" />
      </div>
      <div className="dash-grid">
        <Panel title="Dinners and stars by week" note="From the household's rows: past days only.">
          {r.weeks.length === 0 ? (
            <p className="dash-none">No weeks in this period.</p>
          ) : (
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Week of</th>
                  <th className="dash-num">Dinners</th>
                  <th className="dash-num">With stars</th>
                  {dash.people.map((p) => (
                    <th key={p.id} className="dash-num">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.weeks.map((w) => (
                  <tr key={w.weekStart}>
                    <td>{w.weekStart}</td>
                    <td className="dash-num">{w.dinners}</td>
                    <td className="dash-num">
                      {w.rated} <span className="dash-dim">{pct(w.rated, w.dinners)}</span>
                    </td>
                    {dash.people.map((p) => (
                      <td key={p.id} className="dash-num">
                        {w.byPerson[p.id] ?? 0}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel
          title="When stars come"
          note="Days from the dinner to the first stars on each person's row."
        >
          <Bars tally={r.lag} />
        </Panel>
        <Panel
          title="Who enters whose stars"
          note="Every rating change: the name picked on the device, and whose row it was."
        >
          {r.enteredBy.length === 0 ? (
            <p className="dash-none">Nothing in this period.</p>
          ) : (
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Entered by</th>
                  <th>Whose row</th>
                  <th className="dash-num">Changes</th>
                </tr>
              </thead>
              <tbody>
                {r.enteredBy.map((e) => (
                  <tr key={`${e.by}|${e.whose}`}>
                    <td>{name(e.by)}</td>
                    <td>{e.by != null && e.by === e.whose ? 'Their own' : name(e.whose)}</td>
                    <td className="dash-num">{e.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Where stars are entered">
          <Bars tally={r.layout} />
        </Panel>
        <Panel
          title="Days not rated"
          note="Past days in the last 14 with dinners and no stars at all."
        >
          {r.unrated.length === 0 ? (
            <p className="dash-none">None.</p>
          ) : (
            <ul className="dash-list">
              {r.unrated.map((d) => (
                <li key={d.date}>
                  {d.date}{' '}
                  <span className="dash-dim">
                    · {d.dinners} dinner{d.dinners === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </section>
  );
}

function PlanningSection({ dash }: { dash: DashView }) {
  const p = dash.planning;
  const box = p.sources
    .filter((s) => s.key === 'box_add' || s.key === 'box_drag')
    .reduce((n, s) => n + s.count, 0);
  const suggested = p.suggested.reduce((n, s) => n + s.count, 0);
  return (
    <section className="dash-section">
      <h2>2. Planning</h2>
      <div className="dash-figures">
        <Figure value={p.added} caption="dishes put on days" />
        <Figure value={pct(suggested, box)} caption="of recipe box picks were suggested" />
        <Figure value={p.changes.moved} caption="moved" />
        <Figure value={p.changes.removed} caption="removed" />
        <Figure value={p.changes.reordered} caption="reordered" />
      </div>
      <div className="dash-grid">
        <Panel
          title="Where dishes came from"
          note="Each added dish joined to the control that put it there."
        >
          <Bars tally={p.sources} />
        </Panel>
        <Panel title="Suggested picks, by reason">
          <Bars tally={p.suggested} />
        </Panel>
        <Panel title="How far ahead" note="From the day it was added to the day it is on.">
          <Bars tally={p.lead} labels={LEAD_LABELS} />
        </Panel>
        <Panel title="Where dishes are added">
          <Bars tally={p.layout} />
        </Panel>
      </div>
    </section>
  );
}

function RecipesSection({ dash }: { dash: DashView }) {
  const r = dash.recipes;
  const created = r.created.reduce((n, c) => n + c.count, 0);
  return (
    <section className="dash-section">
      <h2>3. Getting recipes in</h2>
      <div className="dash-figures">
        <Figure value={created} caption="new dishes" />
        <Figure value={r.shareSheetOpens} caption="dish forms opened from the share sheet" />
        <Figure value={r.bookmarkOpens} caption="dish forms opened from the browser bookmark" />
        <Figure value={r.previews.total} caption="link previews asked for" />
        <Figure
          value={pct(r.previews.recipe, r.previews.total)}
          caption="of previews gave a recipe"
        />
      </div>
      <div className="dash-grid">
        <Panel title="How new dishes came">
          <Bars tally={r.created} />
        </Panel>
        <Panel title="Link previews by site">
          {r.byHost.length === 0 ? (
            <p className="dash-none">Nothing in this period.</p>
          ) : (
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Site</th>
                  <th className="dash-num">Asked</th>
                  <th className="dash-num">Recipe</th>
                  <th className="dash-num">Name only</th>
                  <th className="dash-num">Nothing</th>
                </tr>
              </thead>
              <tbody>
                {r.byHost.map((h) => (
                  <tr key={h.host}>
                    <td>{h.host}</td>
                    <td className="dash-num">{h.total}</td>
                    <td className="dash-num">{h.recipe}</td>
                    <td className="dash-num">{h.name}</td>
                    <td className={`dash-num${h.nothing > 0 ? ' dash-warn' : ''}`}>{h.nothing}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </section>
  );
}

function FrictionSection({ dash }: { dash: DashView }) {
  const f = dash.friction;
  const refused = f.refused.reduce((n, r) => n + r.count, 0);
  const searches = f.searches.reduce((n, s) => n + s.total, 0);
  const empty = f.searches.reduce((n, s) => n + s.empty, 0);
  return (
    <section className="dash-section">
      <h2>4. Friction</h2>
      <div className="dash-figures">
        <Figure value={refused} caption="changes refused" />
        <Figure value={pct(empty, searches)} caption={`of ${searches} searches found nothing`} />
        <Figure
          value={`${f.cookPresses.short} of ${f.cookPresses.total}`}
          caption="Cook presses opened fewer recipes than the day has"
        />
      </div>
      <div className="dash-grid">
        <Panel title="Refused changes" note="What was asked, and the contract's error code.">
          {f.refused.length === 0 ? (
            <p className="dash-none">None in this period.</p>
          ) : (
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Change</th>
                  <th>Code</th>
                  <th className="dash-num">Times</th>
                </tr>
              </thead>
              <tbody>
                {f.refused.map((r) => (
                  <tr key={`${r.method} ${r.route} ${r.code}`}>
                    <td>
                      <code>
                        {r.method} {r.route}
                      </code>
                    </td>
                    <td>{r.code}</td>
                    <td className="dash-num">{r.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Searches by screen">
          {f.searches.length === 0 ? (
            <p className="dash-none">No searches in this period.</p>
          ) : (
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Screen</th>
                  <th className="dash-num">Searches</th>
                  <th className="dash-num">Found nothing</th>
                </tr>
              </thead>
              <tbody>
                {f.searches.map((s) => (
                  <tr key={s.screen}>
                    <td>
                      <code>{s.screen}</code>
                    </td>
                    <td className="dash-num">{s.total}</td>
                    <td className="dash-num">
                      {s.empty} <span className="dash-dim">{pct(s.empty, s.total)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </section>
  );
}
