/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Which Api implementation to use: 'http' (default) or 'fake'. */
  readonly VITE_API?: 'fake' | 'http';
}

/** The build: the git commit it was made from, or `dev` (vite.config.ts; design section 5, Usage log). */
declare const __APP_VERSION__: string;

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
