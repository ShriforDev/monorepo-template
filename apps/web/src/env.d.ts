interface ImportMetaEnv {
  /** Public API base URL, baked in at build time. Never put secrets in VITE_* variables. */
  readonly VITE_API_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** The app's package.json version, injected at build time. */
declare const __APP_VERSION__: string
