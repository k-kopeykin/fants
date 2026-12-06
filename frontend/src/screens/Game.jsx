import { useEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { api } from '../api'
import { HEATS, mediaUrl, MODES, play, TARGETS, vibrate, whoLabel } from '../lib'
import { Icon } from '../ui'

function useWakeLock(active) {
  useEffect(() => {
    let lock = null
    const request = async () => {
      try { if (active && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen') } catch { /* unsupported */ }
    }
    request()
    const onVis = () => { if (document.visibilityState === 'visible') request() }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      try { lock?.release() } catch { /* ignore */ }
    }
  }, [active])
}

function Timer({ seconds, soundOn }) {
  const total = seconds * 1000
  const [left, setLeft] = useState(total)
  const [running, setRunning] = useState(false)
  const endRef = useRef(0)

  useEffect(() => { setLeft(total); setRunning(false) }, [total])
  useEffect(() => {
    if (!running) return
    endRef.current = Date.now() + left
    const id = setInterval(() => {
      const rem = Math.max(0, endRef.current - Date.now())
      setLeft(rem)
      if (rem <= 0) {
        clearInterval(id)
        setRunning(false)
        play('timer', soundOn)
        vibrate([120, 60, 120])
      }
    }, 200)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])

  const C = 2 * Math.PI * 30
  const frac = total ? left / total : 0
  const ended = left <= 0
  function toggle() {
    if (ended) { setLeft(total); setRunning(true) }
    else setRunning((r) => !r)
  }
  function reset() { setRunning(false); setLeft(total) }

  return (
    <div className={`timer-block ${ended ? 'ended' : ''}`}>
      <button className="ring-wrap" onClick={toggle} title={running ? 'Пауза' : 'Старт'}>
        <svg width="76" height="76" viewBox="0 0 76 76" style={{ transform: 'rotate(-90deg)' }}>
          <circle cx="38" cy="38" r="30" fill="none" stroke="var(--surf2)" strokeWidth="6" />
          <circle cx="38" cy="38" r="30" fill="none" stroke={ended ? 'var(--fire)' : 'var(--cyan)'} strokeWidth="6"
            strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)}
            style={{ transition: 'stroke-dashoffset .2s linear' }} />
        </svg>
        <span className="timer-num">{Math.ceil(left / 1000)}</span>
      </button>
      <div className="flex-1">
        <b className="block text-sm">{ended ? 'Время вышло!' : running ? 'Идёт отсчёт' : 'Таймер'}</b>
        <span className="text-xs text-[var(--mut)]">{ended ? 'нажми, чтобы повторить' : 'нажми на круг — старт/пауза'}</span>
      </div>
      <button className="ibtn" onClick={reset} title="Сброс"><Icon name="reset" /></button>
    </div>
  )
}

function Confetti({ burst }) {
  if (!burst) return null
  const colors = ['var(--mint)', 'var(--mag)', 'var(--cyan)', 'var(--amber)']
  return (
    <div className="confetti" key={burst}>
      {Array.from({ length: 14 }).map((_, i) => (
        <span key={i} style={{
          '--dx': `${(Math.random() * 2 - 1) * 160}px`,
          '--dy': `${-60 - Math.random() * 140}px`,
          '--rot': `${Math.random() * 360}deg`,
          '--clr': colors[i % 4],
        }} />
      ))}
    </div>
  )
}

export default function Game({ state, onChange, onStop, onEdit, sound, notify }) {
  const s = state.session
  const f = state.fantasy
  const [handoff, setHandoff] = useState(Boolean(f))
  const [busy, setBusy] = useState(false)
  const [burst, setBurst] = useState(0)
  const x = useMotionValue(0)
  const opacity = useMotionValue(1)
  const rotate = useTransform(x, [-220, 220], [-12, 12])
  const okOp = useTransform(x, [40, 110], [0, 1])
  const noOp = useTransform(x, [-110, -40], [1, 0])
  const soundOn = sound && s?.mode === 'action'
  useWakeLock(s?.mode === 'action')

  async function commit(done) {
    if (busy || !f) return
    setBusy(true)
    const dir = done ? 1 : -1
    await Promise.all([
      animate(x, dir * 520, { duration: .22, ease: 'easeIn' }),
      animate(opacity, 0, { duration: .22 }),
    ])
    try {
      const next = done ? await api.done() : await api.skip()
      play(done ? 'done' : 'skip', soundOn)
      if (done) { vibrate(30); setBurst((b) => b + 1) }
      onChange(next)
      setHandoff(done && Boolean(next.fantasy))
    } catch (e) { notify(e.message) }
    x.set(0); opacity.set(1)
    setBusy(false)
  }

  async function call(fn, withHandoff = false) {
    try {
      const next = await fn()
      onChange(next)
      if (withHandoff) setHandoff(Boolean(next.fantasy))
    } catch (e) { notify(e.message) }
  }

  function onDragEnd(_, info) {
    if (info.offset.x > 90 || info.velocity.x > 500) commit(true)
    else if (info.offset.x < -90 || info.velocity.x < -500) commit(false)
    else animate(x, 0, { type: 'spring', stiffness: 320, damping: 26 })
  }

  const heatIdx = HEATS.findIndex((h) => h.id === s.heat)
  const url = mediaUrl(f)

  return (
    <main className="screen flex flex-col !pb-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button className="chip" onClick={() => call(api.switch, true)} title="Сменить режим">
          <Icon name={MODES[s.mode].icon} size={16} />{MODES[s.mode].label}<Icon name="switch" size={14} />
        </button>
        <div className="flex gap-1.5">
          {HEATS.map((h, i) => (
            <button key={h.id} className={`flame ${i <= heatIdx ? 'on' : ''} ${i === 2 ? 'f3' : ''}`}
              title={h.label} onClick={() => { play('heat', soundOn); call(() => api.heat(h.id)) }}>
              <Icon name="flame" />
            </button>
          ))}
        </div>
      </div>

      {!f ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <div className="text-5xl">🫙</div>
          <b className="font-disp text-lg">Колода исчерпана</b>
          <p className="max-w-[300px] text-sm text-[var(--mut)]">
            На этом жаре и смелости фантов больше нет. Подними жар, верни пропущенные или заверши игру.
          </p>
          {heatIdx < 2 && (
            <button className="btn btn-p max-w-[300px]" onClick={() => call(() => api.heat(HEATS[heatIdx + 1].id))}>
              <Icon name="flame" />Поднять жар
            </button>
          )}
          <button className="btn btn-s max-w-[300px]" onClick={() => call(api.clearSkipped)}>
            <Icon name="refresh" />Вернуть пропущенные
          </button>
          <button className="btn btn-s max-w-[300px]" onClick={onStop}><Icon name="stop" />Завершить</button>
        </div>
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <div className="mb-2 flex items-center justify-between text-[13px] font-extrabold text-[var(--mut)]">
            <span>Задание <span className="text-[var(--mag)]">{whoLabel(s, f)}</span></span>
            <span>✓ {s.done_count}</span>
          </div>

          <div className="relative flex min-h-[220px] flex-1">
            <motion.div key={f.id} className={`fant-card ${f.mode}`} style={{ x, rotate, opacity }}
              drag="x" dragConstraints={{ left: -320, right: 320 }} dragElastic={.2} onDragEnd={onDragEnd}>
              <button className="ibtn absolute right-2 top-2 z-10" title="Редактировать фант"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); onEdit(f) }}>✎</button>
              {url && (
                <div className="media">
                  {f.media_type === 'video'
                    ? <video src={url} autoPlay loop muted playsInline />
                    : <img src={url} alt="" draggable="false" />}
                </div>
              )}
              <div className="cbody">
                <div className="flex flex-wrap gap-1.5">
                  <span className={`badge ${f.mode}`}>{MODES[f.mode].label}</span>
                  <span className={`badge ${f.heat}`}>{HEATS.find((h) => h.id === f.heat)?.label}</span>
                  <span className="badge">{TARGETS[f.target]}</span>
                  <span className="badge">⚡ {f.boldness}</span>
                </div>
                {f.description
                  ? <p className="task">{f.description}</p>
                  : <p className="task text-[var(--mut)]">Гифка — и есть задание</p>}
              </div>
            </motion.div>
            <motion.span className="swipe-hint ok" style={{ opacity: okOp }}>ВЫПОЛНЕНО</motion.span>
            <motion.span className="swipe-hint no" style={{ opacity: noOp }}>ДРУГОЙ</motion.span>
            <Confetti burst={burst} />
          </div>

          {f.timer_seconds > 0 && <Timer key={f.id} seconds={f.timer_seconds} soundOn={soundOn} />}

          <div className="mt-3 grid grid-cols-[1fr_1.5fr] gap-3">
            <button className="btn-skip" disabled={busy} onClick={() => commit(false)}>Другой</button>
            <button className="btn-done" disabled={busy} onClick={() => commit(true)}>Выполнено ✓</button>
          </div>

          {handoff && (
            <div className="handoff" onClick={() => setHandoff(false)}>
              <div className="ho-ic"><Icon name="phone" size={32} /></div>
              <b className="font-disp text-lg">Передай телефон</b>
              <span className="text-sm text-[var(--mut)]">Следующее задание — {whoLabel(s, f)}</span>
              <button className="ho-btn">Открыть задание</button>
            </div>
          )}
        </div>
      )}

      <button className="mt-3 flex items-center justify-center gap-2 py-2 text-sm font-bold text-[var(--mut)]" onClick={onStop}>
        <Icon name="stop" size={16} />Стоп игра
      </button>
    </main>
  )
}