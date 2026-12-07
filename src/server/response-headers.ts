/**
 * What every response tells the browser about how it may be used (design
 * section 9, "Response headers"). The values are the design doc's table; change
 * that first.
 */
import { secureHeaders } from 'hono/secure-headers';

export const responseHeaders = secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    // Anywhere: the dish form shows a recipe page's photo before it is saved.
    imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
    // Screens position things with inline styles. Inline scripts stay refused.
    styleSrc: ["'self'", "'unsafe-inline'"],
    objectSrc: ["'none'"],
    baseUri: ["'none'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  },
  xFrameOptions: 'DENY',
  xContentTypeOptions: true,
  // Not no-referrer: the browser would then send `Origin: null` with the app's
  // own changes, which request-guards.ts refuses.
  referrerPolicy: 'same-origin',
  crossOriginOpenerPolicy: true,
  crossOriginResourcePolicy: true,
  // 180 days. Ignored by browsers over plain http.
  strictTransportSecurity: 'max-age=15552000',
  // Only the headers the design doc lists.
  originAgentCluster: false,
  xDnsPrefetchControl: false,
  xDownloadOptions: false,
  xPermittedCrossDomainPolicies: false,
  xXssProtection: false,
});
