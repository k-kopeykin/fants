import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { boldLabel, HEATS, mediaUrl, MODES, TARGETS } from '../lib'

const TIMERS = [0, 30, 60, 90, 120, 180]

export default function FantasyEditor({ fantasy, onClose, onSaved, onRequestDelete, notify }) {
  const fileRef = useRef(null)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!fantasy) return setDraft(null)
    setDraft({
      description: fantasy.description || '',
      mode: fantasy.mode,
      target: fantasy.target,
      timer_seconds: fantasy.timer_seconds ?? 60,
      heat: fantasy.heat,
      boldness: fantasy.boldness ?? 50,
      media_filename: fantasy.media_filename,
      media_type: fantasy.media_type,
    })
  }, [fantasy])

  if (!fantasy || !draft) return null

  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }))

  async function save() {
    setBusy(true)
    try {
      const updated = await api.update(fantasy.id, {
        description: draft.description,
        mode: draft.mode,
        target: draft.target,
        timer_seconds: Number(draft.timer_seconds),
        heat: draft.heat,
        boldness: Number(draft.boldness),
      })
      notify('Сохранено')
      onSaved(updated)
      onClose()
    } catch (e) { notify(e.message) }
    finally { setBusy(false) }
  }

  function remove() {
    onRequestDelete([fantasy.id])
    onClose()
  }

  async function replaceMedia(file) {
    setBusy(true)
    try {
      const updated = await api.replaceMedia(fantasy.id, file)
      setDraft((d) => ({ ...d, media_filename: updated.media_filename, media_type: updated.media_type }))
      notify('Медиа обновлено')
      onSaved(updated)
    } catch (e) { notify(e.message) }
    finally { setBusy(false) }
  }

  async function removeMedia() {
    setBusy(true)
    try {
      const updated = await api.removeMedia(fantasy.id)
      setDraft((d) => ({ ...d, media_filename: null, media_type: null }))
      notify('Медиа убрано')
      onSaved(updated)
    } catch (e) { notify(e.message) }
    finally { setBusy(false) }
  }

  const url = mediaUrl(draft)

  return (
    <div className="overlay open" onClick={onClose}>
      <section className="sheet editor-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3>Редактор фанта</h3>
          <button className="ibtn" onClick={onClose}>×</button>
        </div>

        <div className="media-preview">
          {url
            ? (draft.media_type === 'video'
              ? <video src={url} autoPlay loop muted playsInline />
              : <img src={url} alt="" />)
            : <div className="grid h-full place-items-center text-4xl">{draft.mode === 'talk' ? '💬' : '🔥'}</div>}
        </div>
        <div className="mb-4 flex gap-2">
          <button className="bbtn" disabled={busy} onClick={() => fileRef.current?.click()}>Заменить медиа</button>
          {url && <button className="bbtn danger" disabled={busy} onClick={removeMedia}>Убрать медиа</button>}
          <input ref={fileRef} type="file" hidden accept="image/gif,image/png,image/jpeg,video/mp4,video/webm"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) replaceMedia(file)
            }} />
        </div>

        <label className="mb-4 block">
          <span className="mb-2 block text-sm font-bold">Описание</span>
          <textarea className="fld min-h-[110px]" value={draft.description}
            onChange={(e) => set('description', e.target.value)} />
        </label>

        <div className="mb-4">
          <span className="mb-2 block text-sm font-bold">Режим</span>
          <div className="seg">
            {Object.entries(MODES).map(([id, m]) => (
              <button key={id} className={`seg-btn ${draft.mode === id ? 'on' : ''}`} onClick={() => set('mode', id)}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <span className="mb-2 block text-sm font-bold">Кто выполняет</span>
          <div className="seg">
            {Object.entries(TARGETS).map(([id, label]) => (
              <button key={id} className={`seg-btn ${draft.target === id ? 'on' : ''}`} onClick={() => set('target', id)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <span className="mb-2 block text-sm font-bold">Жар</span>
          <div className="seg">
            {HEATS.map((h) => (
              <button key={h.id} className={`seg-btn ${draft.heat === h.id ? 'on' : ''}`} onClick={() => set('heat', h.id)}>
                {h.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <span className="mb-2 block text-sm font-bold">Таймер</span>
          <div className="timer-chips">
            {TIMERS.map((t) => (
              <button key={t} className={`bbtn ${Number(draft.timer_seconds) === t ? 'on' : ''}`} onClick={() => set('timer_seconds', t)}>
                {t === 0 ? 'Выкл' : `${t}с`}
              </button>
            ))}
            <input className="fld !w-24 !py-2 text-center" type="number" min="0" max="600" step="15"
              value={draft.timer_seconds} onChange={(e) => set('timer_seconds', e.target.value)} />
          </div>
        </div>

        <div className="slider-card mb-5">
          <div className="mb-3 flex justify-between text-sm font-bold">
            <span>Смелость</span>
            <span className="text-[var(--amber)]">{boldLabel(draft.boldness)} · {draft.boldness}</span>
          </div>
          <input type="range" min="0" max="100" value={draft.boldness} onChange={(e) => set('boldness', Number(e.target.value))} />
        </div>

        <button className="btn btn-p" disabled={busy} onClick={save}>Сохранить</button>
        <button className="btn btn-s mt-3 !text-[var(--danger)]" disabled={busy} onClick={remove}>Удалить фант</button>
      </section>
    </div>
  )
}