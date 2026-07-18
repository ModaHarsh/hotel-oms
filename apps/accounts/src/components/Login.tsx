import { useState } from 'react'
import { login } from '../api'
import type { AuthUser } from '../api'

type LoginProps = {
  onSuccess: (user: AuthUser) => void
}

export default function Login({ onSuccess }: LoginProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const user = await login(username, password)
      onSuccess(user)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid username or password',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-xl"
      >
        <p className="text-sm font-medium uppercase tracking-widest text-teal-600">
          Accounts
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Sign in</h1>

        <label className="mt-6 block text-sm font-medium text-slate-600">
          Username
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            autoComplete="username"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-400"
          />
        </label>

        <label className="mt-4 block text-sm font-medium text-slate-600">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-slate-900 outline-none focus:border-teal-400"
          />
        </label>

        {error && (
          <p className="mt-4 text-sm font-medium text-rose-500">{error}</p>
        )}

        <button
          type="submit"
          disabled={busy || !username || !password}
          className="mt-6 w-full rounded-xl bg-teal-600 py-3 font-semibold text-white transition active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-400"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
