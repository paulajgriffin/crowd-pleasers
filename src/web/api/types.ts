/**
 * The one data interface screens use. Two implementations:
 *  - fake (in memory, for the mockup and screen work)
 *  - http (calls the real server; Phase 1 onward)
 *
 * Grouped by area. Each method maps to one route in design section 9.
 */
import type {
  Bootstrap,
  CalendarLink,
  CookCard,
  CookCreate,
  CookMove,
  CookSummary,
  DayNote,
  DayNoteMove,
  DayNoteSet,
  DaySheet,
  DaySheetCook,
  Dish,
  LinkedDish,
  DishCreate,
  DishDetail,
  DishListItem,
  DishQuery,
  DishUpdate,
  FeedbackPatch,
  GroceriesView,
  IdeasView,
  IsoDate,
  LinkPreview,
  Person,
  PersonCreate,
  PersonUpdate,
  Photo,
  PlanView,
  StillToRateView,
  SuggestionsView,
  Tag,
  TagCreate,
  TagList,
  TagUpdate,
  UsageReport,
} from '../../shared/types';
import type { DashDays, DashView } from '../../shared/dash';

export type StoredFeedback = DaySheetCook['feedback'][number];

export interface Api {
  /** GET /api/bootstrap */
  bootstrap(): Promise<Bootstrap>;

  // --- People and dishes (Phase 2 agent A1) -------------------------------
  people: {
    /** GET /api/people */
    list(): Promise<Person[]>;
    /** POST /api/people */
    create(input: PersonCreate): Promise<Person>;
    /** PATCH /api/people/:id */
    update(id: string, input: PersonUpdate): Promise<Person>;
    /** DELETE /api/people/:id — refused once they have feedback. */
    remove(id: string): Promise<void>;
  };
  dishes: {
    /** GET /api/dishes?q=&sort=&archived=, and the filter: &tag=&course=&cuisine=&method= (each may repeat). */
    list(query?: DishQuery): Promise<DishListItem[]>;
    /** GET /api/dishes/linked?link= — the dish that has this page's link (design 6.6). */
    linked(link: string): Promise<LinkedDish>;
    /** GET /api/dishes/:id */
    get(id: string): Promise<DishDetail>;
    /** POST /api/dishes — `conflict` if the name exists (ignoring case). */
    create(input: DishCreate): Promise<Dish>;
    /** PATCH /api/dishes/:id */
    update(id: string, input: DishUpdate): Promise<Dish>;
    /** DELETE /api/dishes/:id — refused once the dish has been cooked. */
    remove(id: string): Promise<void>;
    /** POST /api/dishes/:id/archive — takes it off every day after today (design 5). */
    archive(id: string): Promise<DishDetail>;
    /** POST /api/dishes/:id/restore */
    restore(id: string): Promise<DishDetail>;
    /** PUT /api/dishes/:id/photo — upload or replace the dish's own photo. */
    setPhoto(id: string, file: Blob): Promise<Photo>;
    /** DELETE /api/dishes/:id/photo */
    removePhoto(id: string): Promise<void>;
  };
  // --- Tags (design section 5, Tags) ---------------------------------------
  tags: {
    /** GET /api/tags — the household's list, every group in order. */
    list(): Promise<TagList>;
    /** POST /api/tags — `conflict` if the name is on the list, in any group. */
    create(input: TagCreate): Promise<Tag>;
    /** PATCH /api/tags/:id — rename; the same refusal. */
    rename(id: string, input: TagUpdate): Promise<Tag>;
    /** DELETE /api/tags/:id — it comes off every dish. */
    remove(id: string): Promise<void>;
  };
  /** POST /api/link-preview — never throws for an unreadable page; returns nulls. */
  linkPreview(url: string): Promise<LinkPreview>;

  // --- Plan and cooks (Phase 2 agent A2) ----------------------------------
  plan: {
    /** GET /api/plan?from=&to= */
    get(from: IsoDate, to: IsoDate): Promise<PlanView>;
  };
  cooks: {
    /**
     * POST /api/cooks — `conflict` if the dish is already on that day.
     * `actionId` joins the new cook to the page's own report of what was
     * pressed (design section 5, Usage log).
     */
    create(input: CookCreate, actionId?: string): Promise<CookCard>;
    /** GET /api/cooks/:id */
    get(id: string): Promise<CookSummary>;
    /** PATCH /api/cooks/:id */
    move(id: string, input: CookMove): Promise<CookCard>;
    /** DELETE /api/cooks/:id — also deletes its feedback and photos. */
    remove(id: string): Promise<void>;
  };

  // --- Rating (Phase 2 agent A3) ------------------------------------------
  days: {
    /** GET /api/days/:date */
    get(date: IsoDate): Promise<DaySheet>;
    /** PUT /api/days/:date/note — set or replace; empty text removes it (returns null). */
    setNote(date: IsoDate, input: DayNoteSet): Promise<DayNote | null>;
    /** PATCH /api/days/:date/note — `conflict` if the target day already has a note. */
    moveNote(date: IsoDate, input: DayNoteMove): Promise<DayNote>;
    /** DELETE /api/days/:date/note */
    removeNote(date: IsoDate): Promise<void>;
  };
  feedback: {
    /**
     * PUT /api/cooks/:id/feedback/:personId — set any of stars, comment, madeIt.
     * Returns the stored row, or null when the result was empty and was deleted.
     */
    set(cookId: string, personId: string, patch: FeedbackPatch): Promise<StoredFeedback | null>;
  };
  photos: {
    /** POST /api/cooks/:id/photos */
    addToCook(cookId: string, file: Blob): Promise<Photo>;
    /** DELETE /api/photos/:id */
    remove(photoId: string): Promise<void>;
  };

  // --- Ideas (design 6.9) --------------------------------------------------
  ideas: {
    /** GET /api/ideas — every shelf in order, empty ones included. */
    get(): Promise<IdeasView>;
  };
  // --- Internal pages (design 6.13): not for the household as users -----------
  internal: {
    /** GET /api/internal/dash?days= — the usage dashboards. */
    dash(days: DashDays): Promise<DashView>;
  };
  // --- Still to rate (design section 5, Still to rate) ---------------------------
  stillToRate: {
    /**
     * GET /api/still-to-rate?person= — the dinners of the last seven days this
     * person has given no stars to, newest first.
     */
    get(personId: string): Promise<StillToRateView>;
  };
  // --- Suggested dishes (design section 5, Suggestions) ------------------------
  suggestions: {
    /** GET /api/suggestions — the dishes most likely to be cooked next, at most 12. */
    get(): Promise<SuggestionsView>;
  };
  // --- Groceries (design 6.11) ---------------------------------------------
  groceries: {
    /** GET /api/groceries — the next 14 days with their dishes' ingredient lines. */
    get(): Promise<GroceriesView>;
  };

  // --- Calendar feed (design section 5) --------------------------------------
  calendar: {
    /** GET /api/calendar — the feed's path, or null before a link has been made. */
    get(): Promise<CalendarLink>;
    /** POST /api/calendar — make the link, or a new one; the old one stops working. */
    newLink(): Promise<CalendarLink>;
  };

  // --- Usage log (design section 5) -------------------------------------------
  usage: {
    /**
     * POST /api/usage — what happened on the device, a few events at a time.
     * Answers with nothing. The fake records nothing.
     */
    report(batch: UsageReport): Promise<void>;
  };
}
