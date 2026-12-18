import { useEffect, useState } from 'react'
import { isProblem } from '@repo/api-client'
import { api } from './api'

type Health =
  | { state: 'loading' }
  | { state: 'ok' }
  | { state: 'error'; message: string; traceId?: string }

export default function App() {
  const [health, setHealth] = useState<Health>({ state: 'loading' })

  useEffect(() => {
    api
      .GET('/health')
      .then(({ data, error }) => {
        if (data) setHealth({ state: 'ok' })
        else if (isProblem(error)) setHealth({ state: 'error', message: error.title, traceId: error.traceId })
        else setHealth({ state: 'error', message: 'Unexpected response' })
      })
      .catch(() => setHealth({ state: 'error', message: 'API unreachable' }))
  }, [])

  return (
    <main>
      <h1>Web app</h1>
      <p>
        API: <code>{import.meta.env.VITE_API_URL}</code>
      </p>
      {health.state === 'loading' && <p>Checking API health…</p>}
      {health.state === 'ok' && <p className="ok">API is healthy</p>}
      {health.state === 'error' && (
        <p className="error">
          {health.message}
          {health.traceId && <> · ref {health.traceId}</>}
        </p>
      )}
    </main>
  )
}
