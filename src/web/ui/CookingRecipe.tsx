import type { ReactNode } from 'react';
import './CookingRecipe.css';

/** A line of a recipe at a multiple; `asWritten` marks one the multiple did not reach. */
export interface CookingLine {
  text: string;
  asWritten?: boolean;
  /** Where the line's amount is in `text` ("3¾ cups"): set in bold. */
  amount?: readonly [start: number, end: number] | null;
}

function Line({ line }: { line: CookingLine }) {
  const [start, end] = line.amount ?? [0, 0];
  return (
    <>
      {line.text.slice(0, start)}
      {end > start && <strong>{line.text.slice(start, end)}</strong>}
      {line.text.slice(end)}
      {line.asWritten && <span className="cp-as-written"> as written</span>}
    </>
  );
}

/**
 * An ingredient list for cooking from (design 6.5): one line each, ruled,
 * with the headings of the list ("For the crust:") set apart and each line's
 * amount in bold. With `columns` it runs in two columns wherever it is wide
 * enough for them. `size="read"` is for a list to measure from at arm's
 * length; the default suits a narrow column beside the steps.
 */
export function IngredientLines({
  lines,
  label = 'Ingredients',
  columns = false,
  size = 'sm',
}: {
  lines: (CookingLine & { heading?: boolean })[];
  label?: string;
  columns?: boolean;
  size?: 'sm' | 'read';
}) {
  return (
    <ul
      className={`cp-ingredient-lines cp-ingredient-lines--${size}${
        columns ? ' cp-ingredient-lines--columns' : ''
      }`}
      aria-label={label}
    >
      {lines.map((line, i) =>
        line.heading ? (
          <li key={i} className="cp-ingredient-lines__heading">
            {line.text.replace(/:\s*$/, '')}
          </li>
        ) : (
          <li key={i}>
            <Line line={line} />
          </li>
        ),
      )}
    </ul>
  );
}

export interface CookingStepItem {
  /** The name of the step section this step opens, or null. */
  section?: string | null;
  text: string;
  /** The ingredient lines the step calls for, already at the multiple. */
  needs?: CookingLine[];
  /** A quiet line under the step, e.g. that its own amounts are the recipe's. */
  note?: ReactNode;
}

/**
 * A recipe's steps for cooking from (design 6.5): large type, numbered
 * straight through under their section headings. A step can be followed by the
 * ingredient lines it calls for (`needs`), set off by an accent rule at the
 * step's own size with each amount in bold; the dish page does not show them
 * (design section 5, Which ingredients a step names).
 */
export function CookingSteps({ steps }: { steps: CookingStepItem[] }) {
  // Steps are numbered across sections, so each run of steps is its own list.
  const out: ReactNode[] = [];
  let run: ReactNode[] = [];
  const endRun = (n: number) => {
    if (run.length === 0) return;
    out.push(
      <ol key={`steps-${n}`} className="cp-cooking-steps__list">
        {run}
      </ol>,
    );
    run = [];
  };
  steps.forEach((step, i) => {
    if (step.section) {
      endRun(i);
      out.push(
        <h3 key={`section-${i}`} className="cp-cooking-steps__section">
          {step.section.replace(/:\s*$/, '')}
        </h3>,
      );
    }
    run.push(
      <li key={i} value={i + 1} className="cp-cooking-steps__step">
        {step.text
          .split(/\n+/)
          .filter((p) => p.trim())
          .map((p, k) => (
            <p key={k}>{p}</p>
          ))}
        {step.needs && step.needs.length > 0 && (
          <ul className="cp-cooking-steps__needs" aria-label={`Amounts for step ${i + 1}`}>
            {step.needs.map((line, k) => (
              <li key={k}>
                <Line line={line} />
              </li>
            ))}
          </ul>
        )}
        {step.note && <p className="cp-cooking-steps__note">{step.note}</p>}
      </li>,
    );
  });
  endRun(steps.length);
  return <div className="cp-cooking-steps">{out}</div>;
}

/** A free-text recipe for cooking from: exactly as written, in the steps' reading size. */
export function CookingText({ text }: { text: string }) {
  return <p className="cp-cooking-text cp-prose">{text}</p>;
}

/**
 * The yield line of a recipe ("Serves 12"), with a control after it: the
 * multiple, which changes the yield first (design 6.5). A recipe with no yield
 * gives a word in its place ("Amounts"), so the control is in the same spot.
 */
export function RecipeYield({
  children,
  asWritten,
  control,
  aside,
}: {
  children: ReactNode;
  /** The multiple did not reach the yield: it is shown as the recipe gives it. */
  asWritten?: boolean;
  control?: ReactNode;
  /** What else is read with the yield and does not follow the multiple: how long it takes. */
  aside?: ReactNode;
}) {
  return (
    <div className="cp-recipe-yield">
      <span className="cp-recipe-yield__text">
        {children}
        {asWritten && <span className="cp-as-written"> as written</span>}
      </span>
      {control}
      {aside && <span className="cp-recipe-yield__aside">{aside}</span>}
    </div>
  );
}

/** A part of a recipe under its own small heading: "Ingredients", "Steps". */
export function RecipePart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="cp-recipe-part">
      <h3 className="cp-recipe-part__heading">{title}</h3>
      {children}
    </div>
  );
}
