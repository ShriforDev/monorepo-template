import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // One .env for the whole repository, at the root (see .env.example).
  envDir: '../..',
  // Sent as X-Client-Version on every API call.
  define: { __APP_VERSION__: JSON.stringify(version) },
})
