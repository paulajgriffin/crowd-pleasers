import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

interface ShellProps {
  label: string;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: string | null;
}

function Shell({
  id,
  label,
  hideLabel,
  hint,
  error,
  children,
}: ShellProps & { id: string; children: ReactNode }) {
  return (
    <div className="cp-field">
      <label htmlFor={id} className={hideLabel ? 'cp-visually-hidden' : 'cp-field__label'}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <span id={`${id}-hint`} className="cp-field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="cp-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

function describedBy(id: string, { hint, error }: ShellProps) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function TextField({
  label,
  hideLabel,
  hint,
  error,
  id: idProp,
  className,
  ...rest
}: ShellProps & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Shell id={id} label={label} hideLabel={hideLabel} hint={hint} error={error}>
      <input
        id={id}
        className={['cp-input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { label, hint, error })}
        {...rest}
      />
    </Shell>
  );
}

export function TextArea({
  label,
  hideLabel,
  hint,
  error,
  id: idProp,
  rows = 4,
  className,
  ...rest
}: ShellProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Shell id={id} label={label} hideLabel={hideLabel} hint={hint} error={error}>
      <textarea
        id={id}
        rows={rows}
        className={['cp-input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { label, hint, error })}
        {...rest}
      />
    </Shell>
  );
}

export function DateField(props: ShellProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <TextField type="date" {...props} />;
}

export function Select({
  label,
  hideLabel,
  hint,
  error,
  id: idProp,
  options,
  className,
  ...rest
}: ShellProps & {
  options: { value: string; label: string }[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Shell id={id} label={label} hideLabel={hideLabel} hint={hint} error={error}>
      <select
        id={id}
        className={['cp-input', className].filter(Boolean).join(' ')}
        aria-describedby={describedBy(id, { label, hint, error })}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}
