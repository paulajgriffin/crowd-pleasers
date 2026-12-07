/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Which Api implementation to use: 'http' (default) or 'fake'. */
  readonly VITE_API?: 'fake' | 'http';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
