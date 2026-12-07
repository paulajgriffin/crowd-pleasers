import { useId, useState, type CSSProperties } from 'react';
import type { Photo } from '../../shared/types';
import { IconButton, type ButtonSize, type ButtonVariant } from './Button';
import { Dialog } from './Dialog';
import { Icon } from './icons';
import { downsizeImage } from './image';

const TINTS = 6;

/** A stable tint index for a name, so a dish's placeholder never changes colour. */
export function tintFor(name: string): number {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % TINTS;
}

/** The first letter or digit of a name, upper-cased. */
export function initialOf(name: string): string {
  const m = name.trim().match(/[\p{L}\p{N}]/u);
  return (m?.[0] ?? '?').toLocaleUpperCase();
}

export function Placeholder({ name }: { name: string }) {
  const t = tintFor(name);
  return (
    <div
      className="cp-photo__placeholder"
      style={{ background: `var(--tint-${t}-bg)`, color: `var(--tint-${t}-ink)` }}
      aria-hidden="true"
    >
      {initialOf(name)}
    </div>
  );
}

/**
 * A dish or cook photo filling its container at a fixed aspect ratio. Draws
 * the tinted initial tile when there is no photo or it fails to load.
 */
export function PhotoTile({
  photo,
  name,
  variant = 'card',
  ratio,
  alt = '',
}: {
  photo: Photo | null;
  /** The dish name: used for the placeholder and the default alt text. */
  name: string;
  /** `thumb` loads the small file and uses a tighter radius. */
  variant?: 'thumb' | 'card' | 'hero';
  /** CSS aspect ratio, e.g. "1 / 1". Defaults to 4 / 3 (1 / 1 for thumbs). */
  ratio?: string;
  alt?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = photo ? (variant === 'thumb' ? photo.thumbUrl : photo.url) : null;
  const showImage = src != null && src !== failedSrc;
  const style = {
    '--photo-ratio': ratio ?? (variant === 'thumb' ? '1 / 1' : '4 / 3'),
  } as CSSProperties;
  return (
    <div className="cp-photo-wrap">
      <div className={`cp-photo cp-photo--${variant}`} style={style}>
        {showImage ? (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => setFailedSrc(src)}
          />
        ) : (
          <Placeholder name={name} />
        )}
      </div>
    </div>
  );
}

/** A row of photo thumbnails. Tap to view larger; optional remove buttons. */
export function PhotoThumbs({
  photos,
  name,
  onRemove,
}: {
  photos: Photo[];
  name: string;
  onRemove?: (photo: Photo) => void;
}) {
  const [viewing, setViewing] = useState<Photo | null>(null);
  if (photos.length === 0) return null;
  return (
    <>
      <div className="cp-thumbs">
        {photos.map((p, i) => (
          <div key={p.id} className="cp-thumbs__cell">
            <button
              type="button"
              className="cp-thumbs__open"
              aria-label={`View photo ${i + 1} of ${name}`}
              onClick={() => setViewing(p)}
            >
              <PhotoTile photo={p} name={name} variant="thumb" />
            </button>
            {onRemove && (
              <IconButton
                className="cp-thumbs__remove"
                icon="close"
                size="sm"
                tone="onphoto"
                label={`Remove photo ${i + 1}`}
                onClick={() => onRemove(p)}
              />
            )}
          </div>
        ))}
      </div>
      <Dialog open={viewing != null} onClose={() => setViewing(null)} title={name} wide>
        {viewing && (
          <div className="cp-viewer">
            <img src={viewing.url} alt={`Photo of ${name}`} />
          </div>
        )}
      </Dialog>
    </>
  );
}

/**
 * A button that opens the camera or photo library, downsizes the pick
 * (longest edge about 2000px) and hands back a JPEG Blob.
 */
export function PhotoInput({
  onPick,
  label = 'Add photo',
  variant = 'secondary',
  size = 'sm',
  busy,
  disabled,
}: {
  onPick: (file: Blob) => void;
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  busy?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const [working, setWorking] = useState(false);
  const isBusy = busy || working;
  return (
    <label
      htmlFor={id}
      className={`cp-btn cp-btn--${variant}${size !== 'md' ? ` cp-btn--${size}` : ''}`}
      aria-disabled={disabled || isBusy || undefined}
    >
      {isBusy ? (
        <span className="cp-btn__spinner" aria-hidden="true" />
      ) : (
        <Icon name="camera" size={size === 'sm' ? 16 : 20} />
      )}
      {label}
      <input
        id={id}
        type="file"
        accept="image/*"
        className="cp-visually-hidden"
        disabled={disabled || isBusy}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setWorking(true);
          try {
            onPick(await downsizeImage(file));
          } finally {
            setWorking(false);
          }
        }}
      />
    </label>
  );
}
