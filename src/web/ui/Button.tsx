import { useCallback } from 'react';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { Icon, type IconName } from './icons';

/** `ink` is the dark button that ends a mode ("Done" while a day is picked on the Plan). */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'ink';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  block?: boolean;
  children?: ReactNode;
}

function classes({ variant = 'secondary', size = 'md', block }: CommonProps, extra?: string) {
  return [
    'cp-btn',
    `cp-btn--${variant}`,
    size !== 'md' && `cp-btn--${size}`,
    block && 'cp-btn--block',
    extra,
  ]
    .filter(Boolean)
    .join(' ');
}

const iconSize = (size: ButtonSize = 'md') => (size === 'sm' ? 16 : size === 'lg' ? 22 : 20);

/** The one button. `busy` shows a spinner and disables it. */
export function Button({
  variant,
  size,
  icon,
  block,
  busy,
  children,
  className,
  type = 'button',
  disabled,
  ...rest
}: CommonProps & { busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={classes({ variant, size, block }, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? (
        <span className="cp-btn__spinner" aria-hidden="true" />
      ) : (
        icon && <Icon name={icon} size={iconSize(size)} />
      )}
      {children}
    </button>
  );
}

/** A link that looks like a Button. */
export function ButtonLink({
  variant,
  size,
  icon,
  block,
  children,
  className,
  ...rest
}: CommonProps & LinkProps) {
  return (
    <Link className={classes({ variant, size, block }, className)} {...rest}>
      {icon && <Icon name={icon} size={iconSize(size)} />}
      {children}
    </Link>
  );
}

/**
 * A link to another site that looks like a Button. It always opens in a new
 * tab, without giving that site a handle on this one.
 */
export function ButtonAnchor({
  variant,
  size,
  icon,
  block,
  children,
  className,
  ...rest
}: CommonProps & { href: string } & Omit<
    AnchorHTMLAttributes<HTMLAnchorElement>,
    'target' | 'rel'
  >) {
  return (
    <a
      className={classes({ variant, size, block }, className)}
      target="_blank"
      rel="noopener noreferrer"
      {...rest}
    >
      {icon && <Icon name={icon} size={iconSize(size)} />}
      {children}
    </a>
  );
}

/**
 * A bookmark to drag to the browser's bookmarks bar, looking like a Button.
 * `address` is a `javascript:` link, which React refuses to write, so it is set
 * on the element itself. The bookmark takes its name from the text. It does
 * nothing here: pressing it calls `onPress`, to say to drag it.
 */
export function BookmarkButton({
  address,
  onPress,
  children,
}: {
  address: string;
  onPress: () => void;
  children: string;
}) {
  const setAddress = useCallback(
    (a: HTMLAnchorElement | null) => a?.setAttribute('href', address),
    [address],
  );
  return (
    <a
      ref={setAddress}
      className={classes({})}
      onClick={(e) => {
        e.preventDefault();
        onPress();
      }}
    >
      <Icon name="link" size={iconSize()} />
      {children}
    </a>
  );
}

/**
 * Add / Added, for a dish that can be put somewhere: in a DishCard's footer
 * slot, or at the end of a DishRow (design 6.1, "Picking a day"). "Add" calls
 * `onAdd`. Once `added` it reads "Added" with a check mark, filled in the
 * accent like Scheduled on Ideas, and does nothing more. It stays a button,
 * so the keyboard focus that pressed it is not lost.
 */
export function AddButton({
  added,
  busy,
  label,
  onAdd,
}: {
  added: boolean;
  busy?: boolean;
  /** Accessible name, naming the dish: "Add Ravioli", "Added Ravioli". */
  label: string;
  onAdd: () => void;
}) {
  if (added) {
    return (
      <button
        type="button"
        className={classes({ variant: 'primary', size: 'sm' }, 'cp-btn--done')}
        aria-disabled="true"
        aria-label={label}
      >
        <Icon name="check" size={iconSize('sm')} />
        Added
      </button>
    );
  }
  return (
    <Button size="sm" icon="plus" busy={busy} aria-label={label} onClick={onAdd}>
      Add
    </Button>
  );
}

/** An icon-only button. `label` is required: it is the accessible name and tooltip. */
export function IconButton({
  icon,
  label,
  size = 'md',
  tone = 'plain',
  className,
  type = 'button',
  ...rest
}: {
  icon: IconName;
  label: string;
  size?: 'sm' | 'md';
  /** `onphoto` for buttons drawn over an image; `outlined` has a border and a surface of its own. */
  tone?: 'plain' | 'onphoto' | 'outlined';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={[
        'cp-icon-btn',
        size === 'sm' && 'cp-icon-btn--sm',
        tone === 'onphoto' && 'cp-icon-btn--onphoto',
        tone === 'outlined' && 'cp-icon-btn--outlined',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      <Icon name={icon} size={size === 'sm' ? 16 : 20} />
    </button>
  );
}
