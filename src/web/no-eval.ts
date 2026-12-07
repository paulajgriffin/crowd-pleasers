/**
 * Imported first by main.tsx. The app's pages may not build code from text
 * (design section 9, Response headers), and zod would try it once on every
 * page load to find out, which the browser reports as an error. Tell it not to.
 */
import { z } from 'zod';

z.config({ jitless: true });
