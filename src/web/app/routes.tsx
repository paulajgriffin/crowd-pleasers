import { createBrowserRouter, Navigate, Outlet, type RouteObject } from 'react-router';
import { CookDayRedirect, CookRedirect, DishCookRedirect } from '../features/cooks/CookRedirect';
import { DaySheetPage } from '../features/rate/DaySheetPage';
import { DishesPage } from '../features/dishes/DishesPage';
import { DishFormPage } from '../features/dishes/DishFormPage';
import { DishPage } from '../features/dishes/DishPage';
import { GroceriesPage } from '../features/groceries/GroceriesPage';
import { HouseholdPage } from '../features/household/HouseholdPage';
import { IdeasPage } from '../features/ideas/IdeasPage';
import { PlanPage } from '../features/plan/PlanPage';
import { DashPage } from '../internal/DashPage';
import { KitPage } from './KitPage';
import { Layout, type RouteHandle } from './Layout';
import { NotFoundPage } from './NotFoundPage';
import { paths } from './paths';
import { SessionProvider } from './session';

function Root() {
  return (
    <SessionProvider>
      <Outlet />
    </SessionProvider>
  );
}

const sheet: RouteHandle = { chrome: 'none' };

/** Every page in the app chrome. Layout also draws one under the rating sheet. */
const pages: RouteObject[] = [
  { index: true, element: <PlanPage /> },
  { path: 'days/:date/rate', element: <DaySheetPage />, handle: sheet },
  // The cooking view is gone (design 6.12): its addresses lead to the dish page.
  { path: 'days/:date/cook', element: <CookDayRedirect /> },
  { path: 'cooks/:id', element: <CookRedirect /> },
  { path: 'ideas', element: <IdeasPage /> },
  // The new recipe page was removed (design 6.10): its old links go to Ideas.
  { path: 'ideas/new/:id', element: <Navigate to={paths.ideas()} replace /> },
  { path: 'groceries', element: <GroceriesPage /> },
  { path: 'dishes', element: <DishesPage /> },
  { path: 'dishes/new', element: <DishFormPage /> },
  { path: 'dishes/:id', element: <DishPage /> },
  { path: 'dishes/:id/edit', element: <DishFormPage /> },
  { path: 'dishes/:id/cook', element: <DishCookRedirect /> },
  { path: 'household', element: <HouseholdPage /> },
  { path: 'kit', element: <KitPage /> },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter([
  // Internal pages (design 6.13): outside the app's chrome and "who are you?".
  { path: 'internal/dash', element: <DashPage /> },
  {
    element: <Root />,
    children: [
      {
        element: <Layout pages={pages} />,
        children: pages,
      },
    ],
  },
]);
