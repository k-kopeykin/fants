export const MODES = {
  talk: { label: 'Разговоры', sub: 'для общественного места', icon: 'chat' },
  action: { label: 'Действия', sub: 'наедине', icon: 'flame' },
}
export const HEATS = [
  { id: 'warm', label: 'Тепло' },
  { id: 'hot', label: 'Горячо' },
  { id: 'fire', label: 'Огонь' },
]
export const TARGETS = { m: 'М', f: 'Ж', both: 'Оба' }
export const boldLabel = (v) => (v <= 20 ? 'Классика' : v <= 45 ? 'Лёгкое' : v <= 70 ? 'Смелее' : 'Эксперименты')
export const mediaUrl = (f) => (f?.media_filename ? `/media/${f.media_filename}` : null)
export const whoLabel = (s, f) => (f?.target === 'both' ? 'для двоих' : s?.turn === 'm' ? 'для парня' : 'для девушки')
export const heatLabel = (id) => HEATS.find((h) => h.id === id)?.label || id
export const fmtDuration = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

export function vibrate(pattern) {
  try { navigator.vibrate?.(pattern) } catch { /* unsupported */ }
}

let ctx
export function play(name, enabled) {
  if (!enabled) return
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)()
    if (ctx.state === 'suspended') ctx.resume()
    const t = ctx.currentTime
    const note = (f, at, d, type = 'sine', g = .08) => {
      const o = ctx.createOscillator(), v = ctx.createGain()
      o.type = type; o.frequency.value = f
      v.gain.setValueAtTime(0, t + at)
      v.gain.linearRampToValueAtTime(g, t + at + .01)
      v.gain.exponentialRampToValueAtTime(.0001, t + at + d)
      o.connect(v).connect(ctx.destination)
      o.start(t + at); o.stop(t + at + d + .05)
    }
    if (name === 'done') { note(523, 0, .12); note(784, .1, .18) }
    else if (name === 'skip') note(300, 0, .1, 'triangle')
    else if (name === 'heat') { note(220, 0, .15, 'sawtooth', .05); note(330, .08, .15, 'sawtooth', .05) }
    else if (name === 'timer') { note(880, 0, .12); note(880, .18, .12); note(1175, .36, .25) }
  } catch { /* unsupported */ }
}