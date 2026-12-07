/** A small inline icon set (24px grid, 1.75 stroke). No icon library. */
import type { SVGProps } from 'react';

export type IconName =
  | 'star'
  | 'plus'
  | 'more'
  | 'camera'
  | 'close'
  | 'check'
  | 'search'
  | 'link'
  | 'book'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-down'
  | 'calendar'
  | 'utensils'
  | 'users'
  | 'edit'
  | 'trash'
  | 'chef'
  | 'grip'
  | 'idea'
  | 'leftovers'
  | 'note'
  | 'external'
  | 'basket'
  | 'minus'
  | 'sun';

const paths: Record<IconName, React.ReactNode> = {
  star: <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9-4.4-4.1 6-.8z" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18.5" cy="12" r="1.4" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.5A1.5 1.5 0 015.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  link: (
    <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" />
  ),
  book: (
    <path d="M5 4.5h9.5A2.5 2.5 0 0117 7v13H7.5A2.5 2.5 0 015 17.5zM5 17.5A2.5 2.5 0 017.5 15H17" />
  ),
  'chevron-left': <path d="M15 5l-7 7 7 7" />,
  'chevron-right': <path d="M9 5l7 7-7 7" />,
  'chevron-down': <path d="M5 9l7 7 7-7" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  utensils: (
    <path d="M7 3v8M4.5 3v5a2.5 2.5 0 005 0V3M7 11v10M17 21V3c-2.2 1.2-3.5 3.6-3.5 6.5V13H17" />
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5M15.5 5.2a3.5 3.5 0 010 6.6M17.5 14.8c1.9.7 3.1 2.6 3.5 5.2" />
    </>
  ),
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />,
  trash: <path d="M4.5 7h15M10 4h4M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />,
  chef: (
    <path d="M7 14.5V20h10v-5.5M7 14.5a4 4 0 01-1-7.8A4.5 4.5 0 0112 4a4.5 4.5 0 016 2.7 4 4 0 01-1 7.8zM7 17h10" />
  ),
  /** A drag handle: hold and drag to reorder. */
  grip: <path d="M5 8h14M5 12h14M5 16h14" />,
  /** A light bulb: the Ideas tab. */
  idea: (
    <path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 00-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v.5h5V16c0-.8.4-1.6 1.1-2.2A6 6 0 0012 3z" />
  ),
  /** A lidded food container with steam: a day note for leftovers. */
  leftovers: (
    <path d="M10 3.5c-.7.9-.7 2.1 0 3M14 3.5c-.7.9-.7 2.1 0 3M4.5 8.5h15a1 1 0 011 1V11a1 1 0 01-1 1h-15a1 1 0 01-1-1V9.5a1 1 0 011-1zM5 12v5a2 2 0 002 2h10a2 2 0 002-2v-5M8.5 12v2M15.5 12v2" />
  ),
  /** A written page: any other day note ("Grandma visiting"). */
  note: (
    <path d="M14.5 3.5h-8A1.5 1.5 0 005 5v14a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19V8zM14.5 3.5V8H19M8.5 12.5h7M8.5 16h5" />
  ),
  /** Leaves the app: a link to another site, opened in a new tab. */
  external: (
    <path d="M13.5 4.5H19.5V10.5M19.5 4.5l-8.5 8.5M17.5 14v4A1.5 1.5 0 0116 19.5H6A1.5 1.5 0 014.5 18V8A1.5 1.5 0 016 6.5h4" />
  ),
  /** A shopping basket: the Groceries tab. */
  basket: (
    <path d="M3.5 9.5h17l-1.7 8.7a2 2 0 01-2 1.6H7.2a2 2 0 01-2-1.6zM8 9.5l3-5.5M16 9.5l-3-5.5M9.5 13.5v3M14.5 13.5v3" />
  ),
  minus: <path d="M5 12h14" />,
  /** A sun: keeping the screen on (the dish page's switch). */
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
};

const filled = new Set<IconName>(['star', 'more']);

export function Icon({
  name,
  size = 20,
  ...rest
}: { name: IconName; size?: number } & Omit<SVGProps<SVGSVGElement>, 'name'>) {
  const isFilled = filled.has(name);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={isFilled ? 'currentColor' : 'none'}
      stroke={isFilled ? 'none' : 'currentColor'}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
