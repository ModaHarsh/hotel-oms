import { categories } from '../data/menu'

export default function CategoryTabs() {
  // Static for now: the first category is shown as active.
  // Tapping does nothing yet — interactivity comes in Week 2.
  const activeCategory = categories[0]

  return (
    <nav className="shrink-0 bg-white border-b border-slate-200">
      <div className="flex gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {categories.map((category) => {
          const isActive = category === activeCategory
          return (
            <button
              key={category}
              className={
                'shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ' +
                (isActive
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-600')
              }
            >
              {category}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
