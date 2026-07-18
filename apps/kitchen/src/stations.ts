// The one place station colours are defined. Each station lane gets a header
// colour + accent tints derived from the same hue. Tailwind needs complete
// class strings (it can't see interpolated names), so each entry carries the
// full classes it uses.
export interface StationColor {
  header: string // lane header background
  ring: string // subtle cell ring in the lane's hue
  accent: string // qty / highlight text colour
}

export const STATION_COLORS: Record<string, StationColor> = {
  Tandoor: {
    header: 'bg-amber-500',
    ring: 'ring-amber-400/20',
    accent: 'text-amber-400',
  },
  Indian: {
    header: 'bg-green-600',
    ring: 'ring-green-400/20',
    accent: 'text-green-400',
  },
  Chinese: {
    header: 'bg-red-600',
    ring: 'ring-red-400/20',
    accent: 'text-red-400',
  },
  Continental: {
    header: 'bg-blue-600',
    ring: 'ring-blue-400/20',
    accent: 'text-blue-400',
  },
  'South Indian': {
    header: 'bg-purple-600',
    ring: 'ring-purple-400/20',
    accent: 'text-purple-400',
  },
}

// Any station not in the map (a future addition) still renders, just in grey.
export const FALLBACK_COLOR: StationColor = {
  header: 'bg-slate-600',
  ring: 'ring-slate-400/20',
  accent: 'text-slate-400',
}

// The fixed lane order on screen. Unknown stations are appended after these.
export const STATION_ORDER = [
  'Tandoor',
  'Indian',
  'Chinese',
  'Continental',
  'South Indian',
]

export function stationColor(station: string): StationColor {
  return STATION_COLORS[station] ?? FALLBACK_COLOR
}
