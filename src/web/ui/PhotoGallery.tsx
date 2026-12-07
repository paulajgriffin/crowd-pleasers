import { useState } from 'react';
import type { Photo } from '../../shared/types';
import { Dialog } from './Dialog';
import { PhotoTile } from './Photo';
import './PhotoGallery.css';

/**
 * Photos as the centrepiece of a read-only page: the first one large, the
 * rest as a row of tiles. Tap any to view it larger. With no photos it shows
 * `fallback` (e.g. the dish cover) or the placeholder tile, not clickable.
 */
export function PhotoGallery({
  photos,
  name,
  fallback = null,
}: {
  photos: Photo[];
  /** The dish name: for alt text, the viewer title and the placeholder. */
  name: string;
  fallback?: Photo | null;
}) {
  const [viewing, setViewing] = useState<Photo | null>(null);
  const [first, ...rest] = photos;

  if (!first) {
    return (
      <div className="cp-gallery">
        <PhotoTile photo={fallback} name={name} variant="hero" />
      </div>
    );
  }

  return (
    <div className="cp-gallery">
      <button
        type="button"
        className="cp-gallery__open"
        aria-label={`View photo 1 of ${name}`}
        onClick={() => setViewing(first)}
      >
        <PhotoTile photo={first} name={name} variant="hero" alt={`Photo of ${name}`} />
      </button>
      {rest.length > 0 && (
        <div className="cp-gallery__rest">
          {rest.map((p, i) => (
            <button
              key={p.id}
              type="button"
              className="cp-gallery__open"
              aria-label={`View photo ${i + 2} of ${name}`}
              onClick={() => setViewing(p)}
            >
              <PhotoTile photo={p} name={name} variant="card" ratio="1 / 1" />
            </button>
          ))}
        </div>
      )}
      <Dialog open={viewing != null} onClose={() => setViewing(null)} title={name} wide>
        {viewing && (
          <div className="cp-viewer">
            <img src={viewing.url} alt={`Photo of ${name}`} />
          </div>
        )}
      </Dialog>
    </div>
  );
}
