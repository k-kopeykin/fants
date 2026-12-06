const PATHS = {
  flame: 'M12 2c1 4-3 5-3 9a3 3 0 0 0 6 0c0-1-.5-2-1-3 3 1 5 4 5 7a7 7 0 0 1-14 0c0-5 5-7 7-13z',
  chat: 'M21 12a8 8 0 0 1-8 8H5l-2 2v-8a8 8 0 1 1 18-2z',
  bolt: 'M13 2 3 14h7l-1 8 10-12h-7l1-8z',
  sound: 'M11 5 6 9H2v6h4l5 4V5zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12',
  mute: 'M11 5 6 9H2v6h4l5 4V5zM22 9l-6 6M16 9l6 6',
  x: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  back: 'M19 12H5M12 19l-7-7 7-7',
  refresh: 'M21 12a9 9 0 1 1-3-6.7M21 3v6h-6',
  switch: 'M17 3l4 4-4 4M3 7h18M7 21l-4-4 4-4M21 17H3',
  phone: 'M7 2h10v20H7zM11 18h2',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
  reset: 'M3 12a9 9 0 1 0 3-6.7M3 3v6h6',
  stop: 'M6 6h12v12H6z',
  timer: 'M12 8v5l3 2M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9 2h6',
}

export function Icon({ name, size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={PATHS[name] || PATHS.bolt} />
    </svg>
  )
}

export function Spinner() {
  return (
    <div className="grid h-full place-items-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--mag)]" />
    </div>
  )
}