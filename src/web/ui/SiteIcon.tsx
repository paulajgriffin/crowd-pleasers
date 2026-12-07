import { useState, type ReactNode } from 'react';

/**
 * A website's icon (design section 5 and 8, "Site icons").
 *
 * - `badge`: in a white rounded square with a border and soft shadow, for the
 *   corner of a photo, where it must read on any picture. DishCard places it.
 * - `inline`: the bare icon at text size, in front of a link.
 *
 * Decoration only (the dish page names the site), so screen readers skip it.
 * An icon that fails to load shows `fallback` (by default nothing).
 */
export function SiteIcon({
  src,
  variant = 'inline',
  size = variant === 'badge' ? 20 : 18,
  fallback = null,
}: {
  src: string | null;
  variant?: 'badge' | 'inline';
  /** Edge in CSS pixels, badge frame included. */
  size?: number;
  fallback?: ReactNode;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || src === failedSrc) return <>{fallback}</>;
  const img = (
    <img
      className={variant === 'inline' ? 'cp-site-icon cp-site-icon--inline' : undefined}
      src={src}
      alt=""
      width={variant === 'badge' ? size - 6 : size}
      height={variant === 'badge' ? size - 6 : size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailedSrc(src)}
    />
  );
  if (variant === 'inline') return img;
  return (
    <span
      className="cp-site-icon cp-site-icon--badge"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {img}
    </span>
  );
}
