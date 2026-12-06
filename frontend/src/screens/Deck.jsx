import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { HEATS, mediaUrl, MODES, TARGETS } from '../lib'
import { Spinner } from '../ui'

const EMPTY_FILTERS = { q: '', mode: '', heat: '', target: '', media: '', sort: 'new' }
const VIEWS_KEY = 'fanty.views'

const readViews = () => {
  try { return JSON.parse(localStorage.getItem(VIEWS_KEY)) || [] } catch { return [] }
}

export default function Deck({ version, pendingIds, onEdit, onQuickAdd, onRequestDelete, notify, onBump }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(() => new Set())
  const [views, setViews] = useState(readViews)
  const [viewName, setViewName] = useState('')
  const [savingView, setSavingView] = useState(false)
  const [dragId, setDragId] = useState(null)

  async function load() {
    setLoading(true)
    try {
      const list = await api.list(filters)
      setItems(list.filter((f) => !pendingIds.includes(f.id)))
    } catch (e) { notify(e.message) }
    finally { setLoading(false) }
  }

  useEffect(() => {
    const t = setTimeout(load, 200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, version, pendingIds])

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }))

  function persistViews(next) {
    setViews(next)
    try { localStorage.setItem(VIEWS_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  }

  function saveView() {
    const name = viewName.trim()
    if (!name) return
    persistViews([...views, { id: Date.now(), name, filters }])
    setViewName('')
    setSavingView(false)
    notify('Вид сохранён')
  }

  function toggleSelect(id) {
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function exitSelect() {
    setSelecting(false)
    setSelected(new Set())
  }

  async function bulkMode(mode) {
    try {
      await api.bulkMode([...selected], mode)
      notify(`Перенесено: ${selected.size}`)
      exitSelect()
      onBump()
    } catch (e) { notify(e.message) }
  }

  function bulkDelete() {
    const ids = [...selected]
    exitSelect()
    onRequestDelete(ids)
  }

  const manual = filters.sort === 'manual' && !selecting

  function gripDown(e, id) {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragId(id)
  }

  function gripMove(e) {
    if (!dragId) return
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-row]')
    const overId = el ? Number(el.dataset.row) : null
    if (!overId || overId === dragId) return
    setItems((prev) => {
      const from = prev.findIndex((f) => f.id === dragId)
      const to = prev.findIndex((f) => f.id === overId)
      if (from < 0 || to < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return next
    })
  }

  async function gripUp() {
    if (!dragId) return
    setDragId(null)
    try { await api.reorder(items.map((f) => f.id)) }
    catch (e) { notify(e.message) }
  }

  return (
    <main className="screen">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-disp text-xl font-bold">Колода</h2>
        <div className="flex gap-2">
          <button className="ibtn" title="Добавить" onClick={onQuickAdd}>+</button>
          <button className={`ibtn ${selecting ? 'on' : ''}`} title="Выбрать"
            onClick={() => (selecting ? exitSelect() : setSelecting(true))}>✓</button>
        </div>
      </div>

      <div className="views">
        {views.map((v) => (
          <span key={v.id} className="view-chip">
            <button onClick={() => setFilters(v.filters)}>{v.name}</button>
            <i onClick={() => persistViews(views.filter((x) => x.id !== v.id))}>×</i>
          </span>
        ))}
        {savingView ? (
          <span className="view-save">
            <input autoFocus placeholder="Название вида" value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveView() }} />
            <button className="bbtn" onClick={saveView}>OK</button>
          </span>
        ) : (
          <button className="bbtn" onClick={() => setSavingView(true)}>+ Вид</button>
        )}
        {Object.values(filters).some((v, i) => v !== Object.values(EMPTY_FILTERS)[i]) && (
          <button className="bbtn" onClick={() => setFilters(EMPTY_FILTERS)}>Сбросить</button>
        )}
      </div>

      <div className="deck-tools">
        <label className="search">
          <span>🔍</span>
          <input placeholder="Поиск по тексту" value={filters.q} onChange={(e) => setFilter('q', e.target.value)} />
        </label>
        <div className="frow">
          <select className="f" value={filters.mode} onChange={(e) => setFilter('mode', e.target.value)}>
            <option value="">Все режимы</option>
            <option value="talk">Разговоры</option>
            <option value="action">Действия</option>
          </select>
          <select className="f" value={filters.heat} onChange={(e) => setFilter('heat', e.target.value)}>
            <option value="">Любой жар</option>
            {HEATS.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
          </select>
          <select className="f" value={filters.target} onChange={(e) => setFilter('target', e.target.value)}>
            <option value="">Любой исполнитель</option>
            <option value="m">М</option>
            <option value="f">Ж</option>
            <option value="both">Оба</option>
          </select>
          <select className="f" value={filters.media} onChange={(e) => setFilter('media', e.target.value)}>
            <option value="">С медиа и без</option>
            <option value="with">С медиа</option>
            <option value="without">Без медиа</option>
          </select>
          <select className="f" value={filters.sort} onChange={(e) => setFilter('sort', e.target.value)}>
            <option value="new">Сначала новые</option>
            <option value="bold_desc">Смелость ↓</option>
            <option value="bold_asc">Смелость ↑</option>
            <option value="manual">Свой порядок</option>
          </select>
        </div>
      </div>

      {loading ? <Spinner /> : (
        <div className={`deck-list ${selecting ? 'selecting' : ''}`}>
          {items.length === 0 && (
            <div className="empty-list">
              <p className="mb-3">Ничего не найдено</p>
              <button className="btn btn-p" onClick={onQuickAdd}>Добавить фант</button>
            </div>
          )}
          {items.map((f) => {
            const url = mediaUrl(f)
            const checked = selected.has(f.id)
            return (
              <article key={f.id} data-row={f.id}
                className={`row ${checked ? 'checked' : ''} ${dragId === f.id ? 'lift' : ''}`}
                onClick={() => (selecting ? toggleSelect(f.id) : onEdit(f))}>
                {manual && (
                  <span className="grip" title="Перетащить"
                    onPointerDown={(e) => gripDown(e, f.id)}
                    onPointerMove={gripMove}
                    onPointerUp={gripUp}
                    onPointerCancel={gripUp}
                    onClick={(e) => e.stopPropagation()}>⠿</span>
                )}
                <span className="chk">{checked ? '✓' : ''}</span>
                <span className="thumb">
                  {url
                    ? (f.media_type === 'video'
                      ? <video src={url} muted loop playsInline />
                      : <img src={url} alt="" />)
                    : <span>{f.mode === 'talk' ? '💬' : '🔥'}</span>}
                </span>
                <span className="body">
                  <span className={`txt ${f.description ? '' : 'empty'}`}>
                    {f.description || 'Гифка без подписи'}
                  </span>
                  <span className="meta">
                    <span className={`badge ${f.mode}`}>{MODES[f.mode].label}</span>
                    <span className={`badge ${f.heat}`}>{HEATS.find((h) => h.id === f.heat)?.label}</span>
                    <span className="badge">{TARGETS[f.target]}</span>
                    {f.timer_seconds > 0 && <span className="badge">⏱ {f.timer_seconds}</span>}
                    <span className="badge">⚡ {f.boldness}</span>
                  </span>
                </span>
                {f.is_new && <span className="newdot">новый</span>}
              </article>
            )
          })}
        </div>
      )}

      {selecting && selected.size > 0 && (
        <div className="bulkbar">
          <b>{selected.size} выбрано</b>
          <button className="bbtn" onClick={() => bulkMode('talk')}>В разговоры</button>
          <button className="bbtn" onClick={() => bulkMode('action')}>В действия</button>
          <button className="bbtn danger" onClick={bulkDelete}>Удалить</button>
          <button className="bbtn" onClick={exitSelect}>Отмена</button>
        </div>
      )}
    </main>
  )
}