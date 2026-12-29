/**
 * Design 6.6: the dish form, for `/dishes/new` and `/dishes/:id/edit`.
 * Nothing is saved until Save; Cancel leaves the dish exactly as it was.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  detailProperties,
  dishDetails,
  formatMinutes,
  withDetailChanges,
  withDetails,
} from '../../../shared/details';
import { readSentPage } from '../../../shared/page';
import { readPastedRecipe, type PastedReading } from '../../../shared/pasted';
import {
  hasRecipeText,
  recipeExtras,
  recipeFromText,
  recipeToText,
  withExtras,
} from '../../../shared/recipe';
import { checkDishLink } from '../../../shared/rules';
import { assignTags } from '../../../shared/tags';
import type {
  Dish,
  DishDetail,
  JsonValue,
  LinkPreview,
  Photo,
  RecipeDetailKey,
} from '../../../shared/types';
import {
  errorMessage,
  isApiError,
  queryKeys,
  useApi,
  useApiMutation,
  useRefreshAll,
} from '../../api';
import { useGoBack } from '../../app/navigation';
import { paths } from '../../app/paths';
import {
  Button,
  ButtonLink,
  ConfirmDialog,
  Disclosure,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  PageHeader,
  PhotoInput,
  PhotoTile,
  Section,
  StatusLine,
  TextArea,
  ToggleChip,
  TextField,
  useDebouncedCallback,
} from '../../ui';
import {
  DishDetailFields,
  HANDS_ON_FIELD,
  TOTAL_TIME_FIELD,
  detailChangesOf,
  detailErrors,
  type DetailEdits,
} from './DishDetailFields';
import { DishTagFields } from './DishTagFields';
import { cameFromDishPage } from './nav-state';
import { isWebLink, sharedLink } from './shared-link';
import './dishes.css';

interface Fields {
  name: string;
  linkUrl: string;
  cookbookTitle: string;
  cookbookPage: string;
  /** The recipe as text (design 6.6); stored as JSON-LD on Save. */
  recipeText: string;
  /**
   * The imported recipe's other properties (design section 5, Recipes), never
   * shown: they go with the recipe text, replaced or cleared whenever it is.
   */
  recipeExtras: Record<string, JsonValue>;
  notes: string;
}

/** The fields edited as text. */
type TextField = Exclude<keyof Fields, 'recipeExtras'>;

/** What Save will do to the dish's own photo. */
type PhotoChange =
  | { kind: 'keep' }
  | { kind: 'upload'; blob: Blob; previewUrl: string }
  | { kind: 'fromUrl'; url: string }
  | { kind: 'remove' };

const EMPTY: Fields = {
  name: '',
  linkUrl: '',
  cookbookTitle: '',
  cookbookPage: '',
  recipeText: '',
  recipeExtras: {},
  notes: '',
};

function fieldsOf(dish: Dish): Fields {
  return {
    name: dish.name,
    linkUrl: dish.linkUrl ?? '',
    cookbookTitle: dish.cookbookTitle ?? '',
    cookbookPage: dish.cookbookPage ?? '',
    // A recipe can hold details alone (design section 5, Dish details): no text then.
    recipeText: hasRecipeText(dish.recipe) ? recipeToText(dish.recipe) : '',
    recipeExtras: hasRecipeText(dish.recipe) ? recipeExtras(dish.recipe) : {},
    notes: dish.notes ?? '',
  };
}

type LinkStatus =
  /** `lost`: the browser bookmark opened the form, but its recipe did not come along. */
  // `unread`: a link from the share sheet that the server could not read.
  // `kept`: the bookmark's page gave nothing the dish did not have.
  | { kind: 'idle' | 'looking' | 'none' | 'lost' | 'unread' | 'kept' }
  /** `what`: the parts the page offered, in order: title, photo, recipe, details. */
  | { kind: 'found'; what: string[] };

/** "Imported the title, photo and recipe from the recipe page. Change any of them as you like." */
function importedHint(what: string[]): string {
  const list = what.length === 1 ? what[0] : `${what.slice(0, -1).join(', ')} and ${what.at(-1)}`;
  const change =
    what.length === 1 ? 'Change it' : what.length === 2 ? 'Change either' : 'Change any of them';
  return `Imported the ${list} from the recipe page. ${change} as you like.`;
}

/** What reading pasted text did (design 6.6, Pasted recipe text), so Undo can take it back. */
interface PasteRead {
  reading: PastedReading;
  /** The text as pasted, or as stored, which Undo puts back. */
  original: string;
  /** The name the reading filled in, if any. */
  name: string | null;
  /** The time and author fields it filled in. */
  details: DetailEdits;
  leftOutOpen: boolean;
}

const listed = (parts: string[]) =>
  parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
const counted = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The line under the recipe box after a reading: what was read, with Undo,
 * and the lines left out, in full when opened, so nothing pasted goes unseen.
 */
function PastedLine({
  read,
  onUndo,
  onToggleLeftOut,
}: {
  read: PasteRead;
  onUndo: () => void;
  onToggleLeftOut: (open: boolean) => void;
}) {
  const { reading, name, details } = read;
  const what = listed(
    [
      counted(reading.ingredients, 'ingredient'),
      counted(reading.steps, 'step'),
      name && 'the name',
      details.total && 'total time',
      details.handsOn && 'hands-on time',
      details.author && 'author',
    ].filter((w): w is string => !!w),
  );
  // A title that became the name is not left out.
  const leftOut = name ? reading.leftOut.slice(1) : reading.leftOut;
  const first = leftOut[0];
  const short = first && first.length > 48 ? `${first.slice(0, 45).trimEnd()}…` : first;
  return (
    <>
      <StatusLine
        action={
          <Button size="sm" variant="quiet" onClick={onUndo}>
            Undo
          </Button>
        }
      >
        Read as a recipe: {what}.
      </StatusLine>
      {first && (
        <Disclosure
          open={read.leftOutOpen}
          onToggle={onToggleLeftOut}
          summary={
            leftOut.length === 1
              ? `Left out: “${short}”`
              : `Left out: “${short}” and ${counted(leftOut.length - 1, 'more line')}`
          }
        >
          <ul className="dish-form__left-out">
            {leftOut.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </Disclosure>
      )}
    </>
  );
}

/** What Undo puts back after Re-fetch recipe. */
interface BeforeRefetch {
  recipeText: string;
  recipeExtras: Record<string, JsonValue>;
  linkDetails: Partial<Record<RecipeDetailKey, JsonValue>>;
}

/** Re-fetch recipe (design 6.6): `same` and the two after it changed nothing. */
type Refetch =
  | { kind: 'idle' | 'busy' | 'same' | 'no-recipe' | 'unread' }
  | { kind: 'done'; before: BeforeRefetch };

const REFETCH_NOTHING = {
  same: 'The recipe is already the same as on the page.',
  'no-recipe': 'The page gives no recipe that can be read, so nothing was changed.',
  unread: 'The page could not be read, so nothing was changed.',
};

/** The fields Save can refuse, by id, so the form can move to the one to fix. */
const NAME_FIELD = 'dish-form-name';
const LINK_FIELD = 'dish-form-link';

export function DishFormPage() {
  const { id } = useParams();
  return id ? <EditDish key={id} id={id} /> : <NewDish />;
}

/** The form was opened by the browser bookmark: what it read, or null when nothing came. */
interface SentFromPage {
  preview: LinkPreview | null;
}

/** A dish just saved with "Save and add another". */
interface Added {
  id: string;
  name: string;
}

/**
 * The new-dish form. "Save and add another" (design 6.6) starts a fresh form
 * for the next dish: a new key, so nothing of the last one carries over except
 * its cookbook title.
 */
function NewDish() {
  const [params, setParams] = useSearchParams();
  const { hash, pathname, search } = useLocation();
  const api = useApi();
  // From the browser bookmark (design 6.6): the page it read is after the `#`.
  // Read once, then taken out of the address bar.
  const [sent] = useState<SentFromPage | null>(() =>
    params.get('from') === 'page'
      ? { preview: readSentPage(hash, sharedLink(params.get('link'))) }
      : null,
  );
  // Not with `navigate`: Cancel would then go back, in a new tab with nothing to go back to.
  useEffect(() => {
    if (hash.startsWith('#page=')) {
      window.history.replaceState(window.history.state, '', pathname + search);
    }
  }, [hash, pathname, search]);
  // A dish saved earlier with this page's link is filled in, not added again.
  const sentLink = sent ? sharedLink(params.get('link')) : '';
  const linked = useQuery({
    queryKey: queryKeys.linkedDish(sentLink),
    queryFn: () => api.dishes.linked(sentLink),
    enabled: sentLink !== '',
    // Asked once: saving the form must not turn it into another one.
    staleTime: Infinity,
    retry: false,
  });
  const [batch, setBatch] = useState<{ round: number; added: Added | null; cookbook: string }>({
    round: 0,
    added: null,
    cookbook: '',
  });
  const initial =
    batch.round === 0
      ? { ...EMPTY, name: params.get('name') ?? '', linkUrl: sharedLink(params.get('link')) }
      : { ...EMPTY, cookbookTitle: batch.cookbook };
  if (batch.round === 0 && sentLink) {
    if (linked.isPending) return <Loading />;
    // Could not ask, or no such dish: a new dish.
    const found = linked.data?.dishId;
    if (found) return <EditDish key={found} id={found} sent={sent} />;
  }
  return (
    <DishForm
      key={batch.round}
      initial={initial}
      sent={batch.round === 0 ? sent : null}
      added={batch.added}
      onAddAnother={(added, cookbook) => {
        setBatch((b) => ({ round: b.round + 1, added, cookbook }));
        // A name from the Plan's search, or a shared link, was for the first dish only.
        if (params.has('name') || params.has('link')) setParams({}, { replace: true });
        window.scrollTo(0, 0);
      }}
    />
  );
}

function EditDish({ id, sent = null }: { id: string; sent?: SentFromPage | null }) {
  const api = useApi();
  const dish = useQuery({ queryKey: queryKeys.dish(id), queryFn: () => api.dishes.get(id) });
  if (dish.isPending) return <Loading />;
  if (dish.isError) {
    const gone = isApiError(dish.error) && dish.error.code === 'not_found';
    return (
      <>
        <PageHeader title="Edit dish" />
        {gone ? (
          <EmptyState
            icon="utensils"
            title="That dish no longer exists"
            action={<ButtonLink to={paths.dishes()}>All dishes</ButtonLink>}
          />
        ) : (
          <ErrorState message={errorMessage(dish.error)} onRetry={() => dish.refetch()} />
        )}
      </>
    );
  }
  return <DishForm dish={dish.data} initial={fieldsOf(dish.data)} sent={sent} />;
}

function DishForm({
  dish,
  initial,
  sent = null,
  added,
  onAddAnother,
}: {
  dish?: DishDetail;
  initial: Fields;
  sent?: SentFromPage | null;
  /** The dish the last "Save and add another" saved, to confirm it. */
  added?: Added | null;
  /** Present on a new dish: "Save and add another" calls it after saving. */
  onAddAnother?: (added: Added, cookbookTitle: string) => void;
}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const refreshAll = useRefreshAll();
  const cancel = useGoBack(dish ? paths.dish(dish.id) : paths.dishes());

  const [fields, setFields] = useState<Fields>(initial);
  // "No recipe needed" (design 6.6): only a person changes it, and it starts
  // off on a new dish. Nothing an import or a paste does touches it.
  const [noRecipeNeeded, setNoRecipeNeeded] = useState(dish?.noRecipeNeeded ?? false);
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' });
  const [nameError, setNameError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);

  // --- Details (design 6.6, Details) ---
  // Three layers, the later winning: what the latest pasted link gave, what the
  // dish already had, and what the person changed here. So a link fills only
  // what the dish lacked, and a second link replaces what the first one gave.
  const storedDetails = useMemo(() => detailProperties(dish?.recipe), [dish?.recipe]);
  const [linkDetails, setLinkDetails] = useState<Partial<Record<RecipeDetailKey, JsonValue>>>({});
  const [detailEdits, setDetailEdits] = useState<DetailEdits>({});
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [timeErrors, setTimeErrors] = useState<{ total?: string; handsOn?: string }>({});
  const detailProps = withDetailChanges(
    { ...linkDetails, ...storedDetails },
    detailChangesOf(detailEdits),
  );
  /** What is in the form now, for an answer that comes later (Re-fetch recipe). */
  const latest = useRef({ fields, linkDetails });
  useEffect(() => {
    latest.current = { fields, linkDetails };
  });
  /** The recipe Save will store: the text, its other properties, and the details. */
  const recipeOf = (f: Fields) =>
    withDetails(withExtras(recipeFromText(f.recipeText), f.recipeExtras), detailProps);
  // As they stand now, with a course, cuisine and method worked out from the
  // name and ingredients being typed where none is set.
  const shownDetails = dishDetails({ name: fields.name, recipe: recipeOf(fields) });

  // --- Tags (design 6.6, Tags) ---
  // A new dish's switches start as the app would set them and follow the name,
  // the recipe and the times as they are typed; a dish being edited shows what
  // it has. Either way a switch the person pressed stays as they left it.
  const tagList = useQuery({ queryKey: queryKeys.tags, queryFn: () => api.tags.list() });
  const [tagEdits, setTagEdits] = useState<Record<string, boolean>>({});
  const [tagsOpen, setTagsOpen] = useState(false);
  const selectedTags = (() => {
    const all = (tagList.data ?? []).flatMap((g) => g.tags);
    const on = new Set(
      dish
        ? dish.tags.map((t) => t.id)
        : assignTags({ name: fields.name, recipe: recipeOf(fields) }, all),
    );
    for (const [id, pressed] of Object.entries(tagEdits)) {
      if (pressed) on.add(id);
      else on.delete(id);
    }
    // Only tags still on the list.
    return new Set(all.filter((t) => on.has(t.id)).map((t) => t.id));
  })();
  /** Set once a new dish exists, so a retry after a failed photo upload does not create it twice. */
  const createdId = useRef<string | null>(null);

  // Release the preview of a picked photo when it is replaced or the form closes.
  const previewUrl = photo.kind === 'upload' ? photo.previewUrl : null;
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const set = (key: TextField) => (value: string) => {
    setFields((f) => ({
      ...f,
      [key]: value,
      // An emptied recipe takes its other properties with it (design section 5).
      ...(key === 'recipeText' && value.trim() === '' ? { recipeExtras: {} } : {}),
    }));
    if (key === 'name') setNameError(null);
    if (key === 'linkUrl') setLinkError(null);
  };

  // --- Link import: title, photo and recipe from the recipe page (design 6.6) ---
  // A dish's own link was imported when it was saved; a new dish's link was shared
  // to the form (design 6.6, From the share sheet) and is looked up on opening, as
  // is a dish's link when the bookmark opened the form to fill it in.
  const sharedUrl = dish && !sent ? '' : initial.linkUrl.trim();
  const lastLookedUp = useRef(sharedUrl ? '' : initial.linkUrl.trim());
  /** What the last import filled in, so a new link may replace it. */
  const imported = useRef<{ name: string | null; photoUrl: string | null; recipe: string | null }>({
    name: null,
    photoUrl: null,
    recipe: null,
  });
  const [linkStatus, setLinkStatus] = useState<LinkStatus>({
    kind: sharedUrl ? 'looking' : 'idle',
  });
  const lookUp = (raw: string) => {
    const url = raw.trim();
    if (url === lastLookedUp.current) return;
    if (!isWebLink(url)) {
      lastLookedUp.current = url;
      setLinkStatus({ kind: 'idle' });
      return;
    }
    setLinkStatus({ kind: 'looking' });
    importLink(url);
  };
  /**
   * What a link's page gives. The page the bookmark sent, when it has the
   * recipe; else the server's reading, and failing that what the bookmark sent.
   */
  const previewOf = async (url: string): Promise<LinkPreview> => {
    const own = url === sharedUrl ? (sent?.preview ?? null) : null;
    if (own?.recipe) return own;
    const read = await api.linkPreview(url).catch((e: unknown) => {
      if (own) return own;
      throw e;
    });
    return own && !read.recipe && !read.title ? own : read;
  };
  /** Nothing imported: said when the page was sent here, not for a link typed or pasted. */
  const nothingFound = (url: string): LinkStatus => {
    if (url !== sharedUrl) return { kind: 'none' };
    if (!sent) return { kind: 'unread' };
    return { kind: sent.preview ? 'none' : 'lost' };
  };
  /** Get the page's preview and import it; the status says "looking". */
  const importLink = (url: string) => {
    lastLookedUp.current = url;
    queryClient
      .fetchQuery({
        queryKey: queryKeys.linkPreview(url),
        queryFn: () => previewOf(url),
        staleTime: Infinity,
        retry: false,
      })
      .then((preview) => {
        if (lastLookedUp.current !== url) return;
        const title = preview.title?.trim() || null;
        const image = preview.imageUrl;
        const recipe = preview.recipe ? recipeToText(preview.recipe) : null;
        const extras = preview.recipe ? recipeExtras(preview.recipe) : {};
        // The page's details fill what the dish does not have (design 6.6, Details).
        const details = detailProperties(preview.recipe);
        setLinkDetails(details);
        const newDetails = Object.keys(details).some((key) => !(key in storedDetails));
        // Updaters stay pure (React may run them twice); remember what this link
        // imported afterwards. If a value was not replaced, it differs from the
        // remembered import, so the next link will not replace it either.
        const before = { ...imported.current };
        if (title) {
          setFields((f) => {
            const name = f.name.trim();
            return name === '' || name === before.name ? { ...f, name: title } : f;
          });
          imported.current.name = title;
          setNameError(null);
        }
        if (image) {
          setPhoto((current) => {
            // Never replace a photo the person chose or the dish already has.
            const fromEarlierLink = current.kind === 'fromUrl' && current.url === before.photoUrl;
            const empty = current.kind === 'remove' || (current.kind === 'keep' && !dish?.photo);
            return fromEarlierLink || empty ? { kind: 'fromUrl', url: image } : current;
          });
          imported.current.photoUrl = image;
        }
        // Recipe text the person typed, or the dish already had, is kept. Text from
        // an earlier link belongs to that page, so a link without a recipe clears it.
        setFields((f) => {
          const fromEarlierLink = before.recipe !== null && f.recipeText === before.recipe;
          if (recipe) {
            return fromEarlierLink || f.recipeText.trim() === ''
              ? { ...f, recipeText: recipe, recipeExtras: extras }
              : f;
          }
          return fromEarlierLink ? { ...f, recipeText: '', recipeExtras: {} } : f;
        });
        imported.current.recipe = recipe;
        // For a dish the bookmark filled in, only what it lacked; else what the page gave.
        const filling = dish && sent && url === sharedUrl;
        const what = [
          title && !filling && 'title',
          image && !(filling && dish.photo) && 'photo',
          recipe && !(filling && initial.recipeText.trim()) && 'recipe',
          newDetails && 'details',
        ].filter((w): w is string => !!w);
        if (what.length > 0) setLinkStatus({ kind: 'found', what });
        else if (filling && recipe) setLinkStatus({ kind: 'kept' });
        else setLinkStatus(nothingFound(url));
      })
      // A failed lookup is silent.
      .catch(() => {
        if (lastLookedUp.current === url) setLinkStatus(nothingFound(url));
      });
  };
  // --- Re-fetch recipe: the link's page read again, over the recipe in the box (design 6.6) ---
  const [refetch, setRefetch] = useState<Refetch>({ kind: 'idle' });
  /** The link being read again; null once the link changes, so its answer is dropped. */
  const refetching = useRef<string | null>(null);
  const refetchRecipe = async () => {
    const url = fields.linkUrl.trim();
    refetching.current = url;
    setRefetch({ kind: 'busy' });
    // Asked anew, not from an earlier lookup of the same link.
    const preview = await api.linkPreview(url).catch(() => null);
    if (refetching.current !== url) return;
    refetching.current = null;
    if (!preview?.recipe) {
      setRefetch({ kind: preview?.title ? 'no-recipe' : 'unread' });
      return;
    }
    const text = recipeToText(preview.recipe);
    const now = latest.current;
    if (text === now.fields.recipeText.trim()) {
      setRefetch({ kind: 'same' });
      return;
    }
    setRefetch({
      kind: 'done',
      before: {
        recipeText: now.fields.recipeText,
        recipeExtras: now.fields.recipeExtras,
        linkDetails: now.linkDetails,
      },
    });
    const extras = recipeExtras(preview.recipe);
    setFields((f) => ({ ...f, recipeText: text, recipeExtras: extras }));
    setLinkDetails(detailProperties(preview.recipe));
    setPasteRead(null);
  };
  const undoRefetch = (before: BeforeRefetch) => {
    const { recipeText, recipeExtras: extras } = before;
    setFields((f) => ({ ...f, recipeText, recipeExtras: extras }));
    setLinkDetails(before.linkDetails);
    setRefetch({ kind: 'idle' });
  };
  /** What a re-fetch said was about the link as it was. */
  const forgetRefetch = () => {
    refetching.current = null;
    setRefetch({ kind: 'idle' });
  };

  const lookUpSoon = useDebouncedCallback(lookUp, 700);
  // A shared link is imported on opening, as if it had just been pasted.
  useEffect(() => {
    if (sharedUrl && lastLookedUp.current !== sharedUrl) importLink(sharedUrl);
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Pasted recipe text: read into the layout, with Undo (design 6.6) ---
  // What the last reading did, so Undo can take back exactly that.
  const [pasteRead, setPasteRead] = useState<PasteRead | null>(null);
  /** The time and author fields a reading may fill: only empty ones that were not touched. */
  const readDetails = (reading: PastedReading): DetailEdits => {
    const out: DetailEdits = {};
    if (reading.totalMinutes && !shownDetails.totalMinutes && detailEdits.total === undefined) {
      out.total = formatMinutes(reading.totalMinutes);
    }
    if (
      reading.handsOnMinutes &&
      !shownDetails.handsOnMinutes &&
      detailEdits.handsOn === undefined
    ) {
      out.handsOn = formatMinutes(reading.handsOnMinutes);
    }
    if (reading.author && !shownDetails.author && detailEdits.author === undefined) {
      out.author = reading.author;
    }
    return out;
  };
  /**
   * Puts a reading in the box. `original` is the text as it was pasted (or as
   * stored), which Undo puts back; `overAll` drops a link's other properties.
   */
  const applyReading = (reading: PastedReading, original: string, overAll: boolean) => {
    const name = fields.name.trim() === '' && reading.title ? reading.title : null;
    const details = readDetails(reading);
    setFields((f) => ({
      ...f,
      recipeText: reading.text,
      ...(overAll ? { recipeExtras: {} } : {}),
      ...(name ? { name } : {}),
    }));
    if (name) setNameError(null);
    if (Object.keys(details).length > 0) setDetailEdits((edits) => ({ ...edits, ...details }));
    setPasteRead({ reading, original, name, details, leftOutOpen: false });
  };
  const undoReading = () => {
    if (!pasteRead) return;
    const { original, name, details } = pasteRead;
    setFields((f) => ({
      ...f,
      recipeText: original,
      ...(name && f.name === name ? { name: '' } : {}),
    }));
    setDetailEdits((edits) => {
      const next = { ...edits };
      for (const [key, value] of Object.entries(details) as [keyof DetailEdits, string][]) {
        if (next[key] === value) delete next[key];
      }
      return next;
    });
    setPasteRead(null);
  };
  /** A recipe stored as free text that the rules would read offers Read as a recipe. */
  const storedFreeText =
    !!dish?.recipe &&
    typeof dish.recipe.recipeInstructions === 'string' &&
    dish.recipe.recipeIngredient === undefined &&
    fields.recipeText === initial.recipeText;
  const offer = useMemo(
    () => (storedFreeText && !pasteRead ? readPastedRecipe(fields.recipeText) : null),
    [storedFreeText, pasteRead, fields.recipeText],
  );

  // --- The photo as it will be after Save ---
  const shown: Photo | null =
    photo.kind === 'upload'
      ? { id: 'picked', url: photo.previewUrl, thumbUrl: photo.previewUrl }
      : photo.kind === 'fromUrl'
        ? { id: 'from-link', url: photo.url, thumbUrl: photo.url }
        : photo.kind === 'remove'
          ? null
          : (dish?.photo ?? null);

  const save = useApiMutation({
    mutationFn: async ({ fields: f }: { fields: Fields; another: boolean }): Promise<string> => {
      const input = {
        name: f.name,
        linkUrl: f.linkUrl,
        cookbookTitle: f.cookbookTitle,
        cookbookPage: f.cookbookPage,
        recipe: recipeOf(f),
        notes: f.notes,
        noRecipeNeeded,
        photoFromUrl: photo.kind === 'fromUrl' ? photo.url : undefined,
        // What shows at Save is what is stored. Left out when the list could not
        // be read (the server then gives a new dish its tags itself), and on an
        // edit that touched no switch.
        tagIds:
          tagList.data && (!dish || Object.keys(tagEdits).length > 0)
            ? [...selectedTags]
            : undefined,
      };
      const existingId = dish?.id ?? createdId.current;
      let id: string;
      if (existingId) {
        id = (await api.dishes.update(existingId, input)).id;
      } else {
        id = (await api.dishes.create(input)).id;
        createdId.current = id;
      }
      if (photo.kind === 'upload') await api.dishes.setPhoto(id, photo.blob);
      if (photo.kind === 'remove' && dish?.photo) await api.dishes.removePhoto(id);
      return id;
    },
    onSuccess: (id, { fields: f, another }) => {
      if (another && onAddAnother) onAddAnother({ id, name: f.name.trim() }, f.cookbookTitle);
      else if (dish && cameFromDishPage(location.state)) navigate(-1);
      else navigate(paths.dish(id), { replace: true });
    },
    onError: (e) => {
      if (isApiError(e) && e.code === 'conflict') setNameError(e.message);
      else setFormError(errorMessage(e));
    },
  });

  const remove = useApiMutation({
    mutationFn: () => api.dishes.remove(dish!.id),
    // Leave the page first, so it never redraws the dish it just deleted.
    invalidate: false,
    onSuccess: async () => {
      navigate(paths.dishes(), { replace: true });
      await refreshAll();
    },
  });

  // Archive (design section 5): back to the dish page, which says so and offers Restore.
  const archive = useApiMutation({
    mutationFn: () => api.dishes.archive(dish!.id),
    onSuccess: () => navigate(paths.dish(dish!.id), { replace: true }),
  });

  const submit = (another: boolean) => {
    setFormError(null);
    const nameMissing = fields.name.trim() === '';
    // Only a web address is kept as a dish's link (design section 7).
    const link = checkDishLink(fields.linkUrl);
    if (nameMissing) setNameError('Give the dish a name.');
    if (!link.ok) setLinkError(link.message);
    // A time that cannot be read is said at its field, with Details opened to show it.
    const times = detailErrors(detailEdits);
    setTimeErrors(times);
    const timeWrong = times.total !== undefined || times.handsOn !== undefined;
    if (timeWrong) setDetailsOpen(true);
    if (nameMissing || !link.ok) {
      // Save sits below these fields on a phone: bring the first one to fix into view.
      document.getElementById(nameMissing ? NAME_FIELD : LINK_FIELD)?.focus();
      return;
    }
    if (timeWrong) {
      const field = times.total !== undefined ? TOTAL_TIME_FIELD : HANDS_ON_FIELD;
      // Details may only now be opening: its fields are there after this render.
      setTimeout(() => document.getElementById(field)?.focus(), 0);
      return;
    }
    save.mutate({ fields, another });
  };

  return (
    <div className="dish-form-page">
      <PageHeader
        quiet
        eyebrow={dish ? 'Edit dish' : undefined}
        title={dish ? dish.name : 'New dish'}
      />
      {added && (
        <p className="dish__scheduled" role="status">
          <Icon name="check" size={18} />
          <span>
            Added {added.name}. <Link to={paths.dish(added.id)}>See it</Link>
          </span>
        </p>
      )}
      <form
        className="dish-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          submit(false);
        }}
        noValidate
      >
        <TextField
          id={NAME_FIELD}
          label="Name"
          required
          autoFocus={!dish && initial.name === ''}
          autoComplete="off"
          value={fields.name}
          error={nameError}
          onChange={(e) => set('name')(e.target.value)}
        />
        <TextField
          id={LINK_FIELD}
          label="Link"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://"
          error={linkError}
          hint={
            linkStatus.kind === 'looking'
              ? 'Looking up the recipe page…'
              : linkStatus.kind === 'found'
                ? importedHint(linkStatus.what)
                : linkStatus.kind === 'lost'
                  ? 'The recipe did not come along. Go back to the recipe page and press the bookmark again.'
                  : linkStatus.kind === 'unread'
                    ? 'This page could not be read. Name the dish and save it with its link, then add the recipe on a computer with the bookmark on the Household page.'
                    : linkStatus.kind === 'kept'
                      ? 'This dish already has everything the page gives, so nothing was changed.'
                      : 'Paste a recipe link to import its title, photo and recipe.'
          }
          value={fields.linkUrl}
          onChange={(e) => {
            set('linkUrl')(e.target.value);
            forgetRefetch();
            lookUpSoon.call(e.target.value);
          }}
          onPaste={(e) => {
            // Look up right away on paste; the field holds the new value next tick.
            const input = e.currentTarget;
            setTimeout(() => {
              lookUpSoon.cancel();
              lookUp(input.value);
            }, 0);
          }}
          onBlur={(e) => {
            lookUpSoon.cancel();
            lookUp(e.target.value);
          }}
          action={
            dish &&
            isWebLink(fields.linkUrl.trim()) && (
              <Button busy={refetch.kind === 'busy'} onClick={refetchRecipe}>
                Re-fetch recipe
              </Button>
            )
          }
        />
        {refetch.kind === 'done' ? (
          <StatusLine
            action={
              <Button size="sm" variant="quiet" onClick={() => undoRefetch(refetch.before)}>
                Undo
              </Button>
            }
          >
            Recipe re-fetched. Save to keep it.
          </StatusLine>
        ) : (
          refetch.kind !== 'idle' &&
          refetch.kind !== 'busy' && (
            <StatusLine tone="plain" icon={null}>
              {REFETCH_NOTHING[refetch.kind]}
            </StatusLine>
          )
        )}
        <div className="dish-form__pair">
          <TextField
            label="Cookbook"
            autoComplete="off"
            value={fields.cookbookTitle}
            onChange={(e) => set('cookbookTitle')(e.target.value)}
          />
          <TextField
            label="Page"
            autoComplete="off"
            placeholder="142"
            value={fields.cookbookPage}
            onChange={(e) => set('cookbookPage')(e.target.value)}
          />
        </div>

        <DishDetailFields
          open={detailsOpen}
          onToggle={setDetailsOpen}
          shown={shownDetails}
          edits={detailEdits}
          errors={timeErrors}
          onEdit={(changed) => {
            setDetailEdits((edits) => ({ ...edits, ...changed }));
            if ('total' in changed || 'handsOn' in changed) setTimeErrors({});
          }}
        />

        {tagList.data && (
          <DishTagFields
            open={tagsOpen}
            onToggle={setTagsOpen}
            list={tagList.data}
            selected={selectedTags}
            onChange={(tagId, on) => setTagEdits((edits) => ({ ...edits, [tagId]: on }))}
          />
        )}

        <div className="cp-field" role="group" aria-labelledby="dish-form-photo">
          <span id="dish-form-photo" className="cp-field__label">
            Photo
          </span>
          <div className="dish-form__photo">
            {shown && (
              <div className="dish-form__photo-tile">
                <PhotoTile photo={shown} name={fields.name || 'Dish'} alt="The dish photo" />
              </div>
            )}
            <div className="dish-form__photo-actions">
              <PhotoInput
                label={shown ? 'Replace photo' : 'Add photo'}
                onPick={(blob) =>
                  setPhoto({ kind: 'upload', blob, previewUrl: URL.createObjectURL(blob) })
                }
              />
              {shown && (
                <Button
                  size="sm"
                  variant="quiet"
                  icon="close"
                  onClick={() => setPhoto(dish?.photo ? { kind: 'remove' } : { kind: 'keep' })}
                >
                  Remove photo
                </Button>
              )}
            </div>
          </div>
          {!shown && dish?.cover && (
            <span className="cp-field__hint">
              Without its own photo, the dish shows its latest cook photo.
            </span>
          )}
        </div>

        <div className="dish-form__recipe">
          <TextArea
            label="Recipe"
            rows={8}
            value={fields.recipeText}
            onChange={(e) => {
              set('recipeText')(e.target.value);
              // An emptied box is done with the last reading.
              if (e.target.value.trim() === '') setPasteRead(null);
            }}
            onPaste={(e) => {
              // Read only a paste into an empty box, or over all of it: a paste
              // into a recipe that is there is editing (design 6.6).
              const box = e.currentTarget;
              const overAll =
                box.value.trim() === '' ||
                (box.selectionStart === 0 && box.selectionEnd === box.value.length);
              if (!overAll) return;
              const pasted = e.clipboardData.getData('text/plain');
              const reading = readPastedRecipe(pasted);
              if (!reading) return;
              e.preventDefault();
              applyReading(reading, pasted, true);
            }}
          />
          {pasteRead && (
            <PastedLine
              read={pasteRead}
              onUndo={undoReading}
              onToggleLeftOut={(open) => setPasteRead((r) => (r ? { ...r, leftOutOpen: open } : r))}
            />
          )}
          {offer && (
            <StatusLine
              tone="plain"
              icon={null}
              action={
                <Button size="sm" onClick={() => applyReading(offer, fields.recipeText, false)}>
                  Read as a recipe
                </Button>
              }
            >
              This recipe is stored as plain text. Read it as ingredients and steps?
            </StatusLine>
          )}
          {fields.recipeText.trim() === '' && (
            // Only while the box is empty: a dish with a recipe needs no details
            // whatever this says (design section 5, Dishes that need details).
            <div className="dish-form__no-recipe">
              <ToggleChip pressed={noRecipeNeeded} onChange={setNoRecipeNeeded}>
                No recipe needed
              </ToggleChip>
              <span className="cp-field__hint">
                For a dish you know by heart or cook from a book. The app stops saying it needs
                details.
              </span>
            </div>
          )}
        </div>
        <TextArea
          label="Notes"
          rows={4}
          hint="Changes for next time, sizes, timings."
          value={fields.notes}
          onChange={(e) => set('notes')(e.target.value)}
        />

        {formError && <ErrorState message={formError} />}

        <div className="dish-form__actions">
          <div
            className={`dish-form__actions-end${onAddAnother ? ' dish-form__actions-end--stack' : ''}`}
          >
            <Button variant="quiet" onClick={cancel} disabled={save.isPending}>
              Cancel
            </Button>
            {onAddAnother && (
              <Button
                onClick={() => submit(true)}
                busy={save.isPending && save.variables?.another}
                disabled={save.isPending}
              >
                Save and add another
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              busy={save.isPending && !save.variables?.another}
              disabled={save.isPending}
            >
              Save
            </Button>
          </div>
        </div>
      </form>

      {dish?.canDelete && (
        <Section title="Delete">
          <p className="cp-muted">{dish.name} has never been cooked, so it can still be deleted.</p>
          <div>
            <Button variant="danger" icon="trash" onClick={() => setConfirmDelete(true)}>
              Delete dish
            </Button>
          </div>
          {remove.isError && <ErrorState message={errorMessage(remove.error)} />}
        </Section>
      )}

      {dish && !dish.canDelete && !dish.archived && (
        <Section title="Archive">
          <p className="cp-muted">
            {dish.name} has been cooked, so it can't be deleted. Archiving takes it out of the
            Dishes list and Ideas and keeps its history. You can restore it at any time.
          </p>
          <div>
            <Button onClick={() => setConfirmArchive(true)}>Archive dish</Button>
          </div>
          {archive.isError && <ErrorState message={errorMessage(archive.error)} />}
        </Section>
      )}

      {dish && (
        <ConfirmDialog
          open={confirmArchive}
          title={`Archive ${dish.name}?`}
          message="It leaves the Dishes list and Ideas, and comes off any days it is planned for after today. Its past days, ratings and photos are kept, and you can restore it from Archived dishes."
          confirmLabel="Archive"
          busy={archive.isPending}
          onConfirm={() => archive.mutate(undefined, { onSettled: () => setConfirmArchive(false) })}
          onCancel={() => setConfirmArchive(false)}
        />
      )}

      {dish && (
        <ConfirmDialog
          open={confirmDelete}
          title={`Delete ${dish.name}?`}
          message="The dish and its photo are deleted, and it comes off any days it is planned for. This cannot be undone."
          confirmLabel="Delete"
          danger
          busy={remove.isPending}
          onConfirm={() => remove.mutate(undefined, { onSettled: () => setConfirmDelete(false) })}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
