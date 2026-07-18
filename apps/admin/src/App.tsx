import { useCallback, useState } from 'react'
import { clearToken } from './api'
import Login from './components/Login'
import MenuTab from './components/MenuTab'
import TablesTab from './components/TablesTab'
import StationsTab from './components/StationsTab'
import LiveTablesTab from './components/LiveTablesTab'

type Tab = 'menu' | 'tables' | 'stations' | 'live'

const TABS: { id: Tab; label: string }[] = [
  { id: 'menu', label: 'Menu' },
  { id: 'tables', label: 'Tables' },
  { id: 'stations', label: 'Stations' },
  { id: 'live', label: 'Live Tables' },
]

export default function App() {
  const [authed, setAuthed] = useState(false)
  const [tab, setTab] = useState<Tab>('menu')

  const handleUnauthorized = useCallback(() => {
    clearToken()
    setAuthed(false)
  }, [])

  function signOut() {
    clearToken()
    setAuthed(false)
  }

  if (!authed) {
    return <Login onSuccess={() => setAuthed(true)} />
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold uppercase tracking-widest text-indigo-500">
              OMS
            </span>
            <span className="text-sm font-semibold text-slate-400">
              Admin panel
            </span>
          </div>
          <button
            onClick={signOut}
            className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-200"
          >
            Sign out
          </button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-4 sm:px-6">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {tab === 'menu' && <MenuTab onUnauthorized={handleUnauthorized} />}
        {tab === 'tables' && <TablesTab onUnauthorized={handleUnauthorized} />}
        {tab === 'stations' && (
          <StationsTab onUnauthorized={handleUnauthorized} />
        )}
        {tab === 'live' && <LiveTablesTab onUnauthorized={handleUnauthorized} />}
      </main>
    </div>
  )
}
