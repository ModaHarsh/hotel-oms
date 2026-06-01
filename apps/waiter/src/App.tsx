import TopBar from './components/TopBar'
import CategoryTabs from './components/CategoryTabs'
import MenuCard from './components/MenuCard'
import BottomBar from './components/BottomBar'
import { menuItems } from './data/menu'

export default function App() {
  return (
    // Center the app and cap its width so it always looks like a phone screen.
    <div className="h-screen bg-slate-100">
      <div className="mx-auto flex h-screen max-w-[420px] flex-col overflow-hidden bg-slate-50 shadow-xl">
        <TopBar />
        <CategoryTabs />

        <main className="flex-1 overflow-y-auto px-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            {menuItems.map((item) => (
              <MenuCard key={item.id} item={item} />
            ))}
          </div>
        </main>

        <BottomBar />
      </div>
    </div>
  )
}
