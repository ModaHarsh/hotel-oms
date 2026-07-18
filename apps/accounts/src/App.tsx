import { useCallback, useState } from 'react'
import { clearToken } from './api'
import type { AuthUser } from './api'
import Login from './components/Login'
import BillTab from './components/BillTab'
import AuditTab from './components/AuditTab'

type Tab = 'bill' | 'audit'

const TABS: { id: Tab; label: string }[] = [
  { id: 'bill', label: 'Bill' },
  { id: 'audit', label: 'Audit' },
]

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [tab, setTab] = useState<Tab>('bill')

  const handleUnauthorized = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  function signOut() {
    clearToken()
    setUser(null)
  }

  if (!user) {
    return <Login onSuccess={setUser} />
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold uppercase tracking-widest text-teal-600">
              OMS
            </span>
            <span className="text-sm font-semibold text-slate-400">
              Accounts
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">
              {user.username}{' '}
              <span className="text-xs uppercase text-slate-400">
                ({user.role})
              </span>
            </span>
            <button
              onClick={signOut}
              className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-200"
            >
              Sign out
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 px-4 sm:px-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                tab === t.id
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {tab === 'bill' && <BillTab onUnauthorized={handleUnauthorized} />}
        {tab === 'audit' && <AuditTab onUnauthorized={handleUnauthorized} />}
      </main>
    </div>
  )
}
