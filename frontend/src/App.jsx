import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { fmtDuration, heatLabel, MODES } from './lib'
import { Icon, Spinner } from './ui'
import Home from './screens/Home'
import Game from './screens/Game'
import Deck from './screens/Deck'
import QuickAdd from './components/QuickAdd'
import FantasyEditor from './components/FantasyEditor'
import Settings from './components/Settings'

const PENDING_KEY = 'fanty.pendingDeletes'

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } },
}

function PinGate({ onOk }) {
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setErr('')
    try { await api.login(pin); onOk() }
    catch (e2) { setErr(e2.message); setPin('') }
    finally { setBusy(false) }
  }
  return (
    <div className="shell items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-[300px] text-center">
        <div className="ho-ic mx-auto mb-5"><Icon name="lock" size={30} /></div>
        <h1 className="logo mb-1 text-2xl">Fanty</h1>
        <p className="sub mb-5">Введите PIN</p>
        <input className="fld text-center text-xl tracking-[.4em]" type="password" inputMode="numeric"
          autoFocus maxLength={32} value={pin} onChange={(e) => setPin(e.target.value)} />
        {err && <p className="mt-2 text-sm font-bold text-[var(--danger)]">{err}</p>}
        <button className="btn btn-p mt-4" disabled={busy || !pin}>{busy ? '…' : 'Открыть'}</button>
      </form>
    </div>
  )
}

function Summary({ data, onAgain, onSwitch, onHome }) {
  return (
    <div className="screen flex flex-col items-center justify-center gap-3 text-center">
      <div className="text-5xl">🏆</div>
      <h2 className="font-disp text-xl font-bold">Игра завершена</h2>
      <p className="sub">{MODES[data.mode].label} · {heatLabel(data.heat)}</p>
      <div className="my-3 grid w-full max-w-[320px] grid-cols-2 gap-3">
        <div className="sum-cell"><b>{data.done}</b><span className="text-xs text-[var(--mut)]">выполнено</span></div>
        <div className="sum-cell"><b>{data.skipped}</b><span className="text-xs text-[var(--mut)]">пропущено</span></div>
        <div className="sum-cell"><b>{fmtDuration(data.duration_seconds)}</b><span className="text-xs text-[var(--mut)]">длительность</span></div>
        <div className="sum-cell"><b>{heatLabel(data.heat)}</b><span className="text-xs text-[var(--mut)]">жар</span></div>
      </div>
      <button className="btn btn-p max-w-[320px]" onClick={onAgain}><Icon name="refresh" />Ещё раз</button>
      <button className="btn btn-s max-w-[320px]" onClick={onSwitch}><Icon name="switch" />Сменить режим</button>
      <button className="btn btn-s max-w-[320px]" onClick={onHome}><Icon name="back" />На главную</button>
    </div>
  )
}

export default function App() {
  const [auth, setAuth] = useState({ loading: true, locked: false, authorized: false })
  const [screen, setScreen] = useState('home')
  const [game, setGame] = useState({ session: null, fantasy: null })
  const [summary, setSummary] = useState(null)
  const [mode, setMode] = useState(store.get('fanty.mode', 'action'))
  const [bold, setBold] = useState(Number(store.get('fanty.bold', '50')))
  const [sound, setSound] = useState(store.get('fanty.sound', '1') === '1')
  const [counts, setCounts] = useState({ talk: 0, action: 0 })
  const [toast, setToast] = useState(null)
  const [quickOpen, setQuickOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [version, setVersion] = useState(0)
  const [pending, setPending] = useState([])
  const [installEvt, setInstallEvt] = useState(null)
  const pendingRef = useRef([])
  const pendingTimer = useRef(null)
  const toastTimer = useRef(null)

  function notify(msg, action = null) {
    setToast({ msg, action })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), action ? 6000 : 3200)
  }

  function writePending(ids) {
    pendingRef.current = ids
    setPending(ids)
    try {
      ids.length ? localStorage.setItem(PENDING_KEY, JSON.stringify(ids)) : localStorage.removeItem(PENDING_KEY)
    } catch { /* ignore */ }
  }

  async function reloadCounts() {
    const list = await api.list()
    const alive = list.filter((f) => !pendingRef.current.includes(f.id))
    setCounts({
      talk: alive.filter((f) => f.mode === 'talk').length,
      action: alive.filter((f) => f.mode === 'action').length,
    })
  }

  async function bump() {
    setVersion((v) => v + 1)
    try {
      await reloadCounts()
      setGame(await api.current())
    } catch (e) { notify(e.message) }
  }

  async function commitPending() {
    const ids = pendingRef.current
    clearTimeout(pendingTimer.current)
    if (!ids.length) return
    writePending([])
    try { await api.bulkDelete(ids) } catch (e) { notify(e.message) }
    bump()
  }

  function undoDelete() {
    clearTimeout(pendingTimer.current)
    writePending([])
    bump()
    notify('Возвращено')
  }

  function requestDelete(ids) {
    if (!ids.length) return
    if (pendingRef.current.length) commitPending()
    writePending(ids)
    notify(ids.length > 1 ? `Удалено: ${ids.length}` : 'Фант удалён', { label: 'Вернуть', run: undoDelete })
    clearTimeout(pendingTimer.current)
    pendingTimer.current = setTimeout(commitPending, 6000)
  }

  async function boot() {
    try {
      const st = await api.authStatus()
      setAuth({ loading: false, ...st })
      if (st.authorized) {
        try {
          const saved = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]')
          if (saved.length) {
            await api.bulkDelete(saved)
            localStorage.removeItem(PENDING_KEY)
          }
        } catch { /* отложенное удаление применится позже */ }
        const [g] = await Promise.all([api.current(), reloadCounts()])
        setGame(g)
      }
    } catch (e) { setAuth({ loading: false, locked: false, authorized: false }); notify(e.message) }
  }

  useEffect(() => { boot() }, [])
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvt(e) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])
  useEffect(() => { store.set('fanty.mode', mode) }, [mode])
  useEffect(() => { store.set('fanty.bold', String(bold)) }, [bold])
  useEffect(() => { store.set('fanty.sound', sound ? '1' : '0') }, [sound])
  useEffect(() => {
    document.body.dataset.theme = screen === 'game' && game.session ? game.session.mode : mode
  }, [screen, game.session, mode])

  async function start(m, b) {
    try { setGame(await api.start(m, b)); setSummary(null); setScreen('game') }
    catch (e) { notify(e.message) }
  }
  async function stop() {
    try { setSummary(await api.stop()); setGame({ session: null, fantasy: null }); setScreen('summary') }
    catch (e) { notify(e.message) }
  }

  function handleCreated(fantasy, duplicate) {
    bump()
    if (duplicate) notify('Этот файл уже в колоде')
    else notify('Фант добавлен', { label: 'Уточнить', run: () => setEditing(fantasy) })
  }

  if (auth.loading) return <div className="shell"><Spinner /></div>
  if (auth.locked && !auth.authorized) return <PinGate onOk={boot} />

  return (
    <div className="shell">
      <header className="topbar">
        <button className="logo" onClick={() => setScreen('home')}>Fanty</button>
        <div className="flex-1" />
        <button className="ibtn" title="Настройки" onClick={() => setSettingsOpen(true)}>⚙</button>
        <button className={`ibtn ${sound ? 'on' : ''}`} aria-pressed={sound} title={sound ? 'Выключить звук' : 'Включить звук'}
          onClick={() => setSound((s) => !s)}>
          <Icon name={sound ? 'sound' : 'mute'} />
        </button>
        {screen !== 'home' && (
          <button className="ibtn" title="На главную" onClick={() => setScreen('home')}><Icon name="back" /></button>
        )}
      </header>

      {screen === 'home' && (
        <Home mode={mode} setMode={setMode} bold={bold} setBold={setBold} counts={counts}
          hasActive={Boolean(game.session?.is_active)} onStart={() => start(mode, bold)} onResume={() => setScreen('game')}
          onDeck={() => setScreen('deck')} onQuick={() => setQuickOpen(true)} />
      )}
      {screen === 'game' && game.session && (
        <Game state={game} onChange={setGame} onStop={stop} onEdit={setEditing} sound={sound} notify={notify} />
      )}
      {screen === 'deck' && (
        <Deck version={version} pendingIds={pending} onEdit={setEditing} onQuickAdd={() => setQuickOpen(true)}
          onRequestDelete={requestDelete} notify={notify} onBump={bump} />
      )}
      {screen === 'summary' && summary && (
        <Summary data={summary}
          onAgain={() => start(summary.mode, bold)}
          onSwitch={() => start(summary.mode === 'talk' ? 'action' : 'talk', bold)}
          onHome={() => setScreen('home')} />
      )}

      {(screen === 'home' || screen === 'deck') && (
        <button className="fab" title="Добавить фант" onClick={() => setQuickOpen(true)}>+</button>
      )}

      <QuickAdd open={quickOpen} onClose={() => setQuickOpen(false)} notify={notify} onCreated={handleCreated} />

      <FantasyEditor fantasy={editing} onClose={() => setEditing(null)} notify={notify}
        onSaved={() => bump()} onRequestDelete={requestDelete} />

      <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} sound={sound} setSound={setSound}
        counts={counts} installEvt={installEvt} onInstalled={() => setInstallEvt(null)} notify={notify} onBump={bump} />

      {toast && (
        <div className="toast flex items-center gap-3">
          <span>{toast.msg}</span>
          {toast.action && (
            <button className="bbtn" onClick={() => { toast.action.run(); setToast(null) }}>{toast.action.label}</button>
          )}
        </div>
      )}
    </div>
  )
}