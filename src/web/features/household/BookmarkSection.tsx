/**
 * Design 6.7, Add from your browser: the bookmark that sends the recipe page
 * open in this browser to the dish form (design 6.6, From the browser bookmark).
 */
import { useState } from 'react';
import { bookmarkAddress } from '../../../shared/page';
import { BookmarkButton, Section, Stack, StatusLine } from '../../ui';

export function BookmarkSection() {
  const [pressed, setPressed] = useState(false);
  return (
    <Section title="Add from your browser">
      <Stack gap={3}>
        <p className="cp-prose">
          Drag this button to your bookmarks bar. Then, on any recipe page, press the bookmark: the
          recipe opens here as a new dish, ready to check and save. It reads the page in your own
          browser, so it can also add recipes from sites that a pasted link cannot. If you already
          saved the dish with its link, from your phone say, the recipe is filled in there.
        </p>
        <div>
          <BookmarkButton
            address={bookmarkAddress(window.location.origin)}
            onPress={() => setPressed(true)}
          >
            Add to Crowd Pleasers
          </BookmarkButton>
        </div>
        {pressed && (
          <StatusLine tone="plain" icon={null}>
            Drag it to the bookmarks bar, then press it there while a recipe page is open.
          </StatusLine>
        )}
        <p className="cp-muted">
          No bookmarks bar? Press ⇧⌘B on a Mac, or Ctrl+Shift+B on Windows, to show it. Each browser
          needs the bookmark once.
        </p>
      </Stack>
    </Section>
  );
}
