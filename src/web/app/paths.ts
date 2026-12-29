/** Every URL in the app (design section 6). Screens link with these, never by hand. */
import type { IsoDate } from '../../shared/types';

export const paths = {
  /**
   * The Plan. `day` is the day picked with its "+" on the desktop Plan, the
   * one the recipe box is adding to (design 6.1): it is in the address so that
   * Back from a dish page returns with the day still picked.
   */
  plan: (day?: IsoDate) => (day ? `/?day=${day}` : '/'),
  /** The day rating sheet; `cookId` scrolls it to that dish. */
  rateDay: (date: IsoDate, cookId?: string) =>
    `/days/${date}/rate${cookId ? `?cook=${encodeURIComponent(cookId)}` : ''}`,
  /** An old cook link; redirects to `dishCook`. */
  cook: (id: string) => `/cooks/${encodeURIComponent(id)}`,
  ideas: () => '/ideas',
  groceries: () => '/groceries',
  dishes: () => '/dishes',
  /** The Dishes list's view of archived dishes (design 6.4). */
  dishesArchived: () => '/dishes?archived=1',
  /** The Dishes list's view of the dishes that need details (design 6.4). */
  dishesNeedingDetails: () => '/dishes?needs=details',
  /** New dish form; `name` prefills the name field. */
  dishNew: (name?: string) => `/dishes/new${name ? `?name=${encodeURIComponent(name)}` : ''}`,
  dish: (id: string) => `/dishes/${encodeURIComponent(id)}`,
  /** The dish page at one of its cooks: "This cook", and that cook's multiple (design 6.5). */
  dishCook: (dishId: string, cookId: string) =>
    `/dishes/${encodeURIComponent(dishId)}?cook=${encodeURIComponent(cookId)}`,
  dishEdit: (id: string) => `/dishes/${encodeURIComponent(id)}/edit`,
  household: () => '/household',
  kit: () => '/kit',
  /** Internal: the usage dashboards (design 6.13). Linked from nowhere in the app. */
  internalDash: () => '/internal/dash',
};

/** The query parameter `paths.plan(day)` puts the picked day in. */
export const PLAN_DAY_PARAM = 'day';
