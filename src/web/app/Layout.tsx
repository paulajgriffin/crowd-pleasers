/**
 * App chrome (design section 6): Plan, Dishes, Ideas, Groceries, Household.
 * Desktop (900px+): top bar with links and the name chip on the right.
 * Phone: header with the name chip, bottom tab bar.
 * Routes with `handle: { chrome: 'none' }` (the rating sheet) draw their own.
 *
 * On desktop the rating sheet opened from a page is a modal over that page
 * (design 6.2): the page it came from is drawn here as usual and the sheet's
 * route renders on top of it. Pages in the chrome are always drawn from
 * `pages` (not the Outlet), so that page stays mounted, with its state, while
 * the sheet opens and closes over it.
 *
 * It is also where the usage log's reporting is kept up (design section 5,
 * Usage log; `useUsageReporting` in ./usage): the layout and the screen every
 * request names, and a "screen opened" on each move between routes. The screen
 * is the matched route's pattern, never the address.
 */
import {
  matchRoutes,
  NavLink,
  Outlet,
  renderMatches,
  ScrollRestoration,
  useLocation,
  useMatches,
  type RouteObject,
} from 'react-router';
import { Icon, NameChip, useIsWide, type IconName } from '../ui';
import { useSheetBackground } from './navigation';
import { paths } from './paths';
import { useSession } from './session';
import { useUsageReporting } from './usage';
import './app.css';

export interface RouteHandle {
  chrome?: 'app' | 'none';
}

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: paths.plan(), label: 'Plan', icon: 'calendar', end: true },
  { to: paths.dishes(), label: 'Dishes', icon: 'utensils' },
  { to: paths.ideas(), label: 'Ideas', icon: 'idea' },
  { to: paths.groceries(), label: 'Groceries', icon: 'basket' },
  { to: paths.household(), label: 'Household', icon: 'users' },
];

function Brand() {
  return (
    <NavLink to={paths.plan()} className="app-brand">
      {/* The favicon (public/favicon.svg): one drawing for the tab and the top bar. */}
      <img className="app-brand__mark" src="/favicon.svg" alt="" width={28} height={28} />
      Crowd Pleasers
    </NavLink>
  );
}

export function Layout({ pages }: { pages: RouteObject[] }) {
  const { me, changePerson } = useSession();
  const matches = useMatches();
  const chrome =
    [...matches]
      .reverse()
      .map((m) => (m.handle as RouteHandle | undefined)?.chrome)
      .find(Boolean) ?? 'app';
  const location = useLocation();
  const background = useSheetBackground();
  const overPage = chrome === 'none' && background != null;
  useUsageReporting(pages, location, useIsWide());

  if (chrome === 'none' && !overPage) {
    return (
      <>
        <Outlet />
        <ScrollRestoration />
      </>
    );
  }

  return (
    <div className="app">
      <header className="app-top">
        <div className="app-top__inner">
          <Brand />
          <nav className="app-top__nav" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className="app-top__link">
                {n.label}
              </NavLink>
            ))}
          </nav>
          <NameChip name={me.name} onClick={changePerson} />
        </div>
      </header>
      <main className="app-main">
        {renderMatches(matchRoutes(pages, overPage ? background : location))}
      </main>
      <nav className="app-tabs" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="app-tabs__link">
            <Icon name={n.icon} size={24} />
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      {overPage && <Outlet />}
      <ScrollRestoration />
    </div>
  );
}
