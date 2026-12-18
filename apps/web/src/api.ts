import { createApiClient } from '@repo/api-client'

export const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL,
  platform: 'web',
  version: __APP_VERSION__,
})
