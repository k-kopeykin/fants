import { useEffect, useRef, useState } from 'react'
import { api } from '../api'

export default function QuickAdd({ open, onClose, onCreated, notify }) {
  const fileRef = useRef(null)
  const [text, setText] = useState('')
  const [textOpen, setTextOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)

  async function send(file, description = '') {
    if (busy) return
    setBusy(true)
    try {
      const res = await api.quick(file, description)
      setText('')
      setTextOpen(false)
      onCreated(res.fantasy, res.duplicate)
      onClose()
    } catch (e) { notify(e.message) }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!open) return
    function onPaste(e) {
      const file = Array.from(e.clipboardData?.files || [])[0]
      if (file) { e.preventDefault(); send(file) }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, busy])

  if (!open) return null

  return (
    <div className="overlay open" onClick={onClose}
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault(); setDrag(false)
        const file = e.dataTransfer.files?.[0]
        if (file) send(file)
      }}>
      <section className="sheet" onClick={(e) => e.stopPropagation()}
        style={drag ? { borderColor: 'var(--acc)', boxShadow: 'var(--glow)' } : undefined}>
        <div className="sheet-head">
          <h3>Добавить фант</h3>
          <button className="ibtn" onClick={onClose}>×</button>
        </div>

        <div className="qa-grid">
          <button className="qa-tile" disabled={busy} onClick={() => fileRef.current?.click()}>
            <span className="text-3xl">🎞️</span>
            <b>Загрузить GIF</b>
            <span>сразу в «Действия»</span>
          </button>
          <button className="qa-tile" disabled={busy} onClick={() => setTextOpen(true)}>
            <span className="text-3xl">💬</span>
            <b>Написать текст</b>
            <span>сразу в «Разговоры»</span>
          </button>
        </div>

        <input ref={fileRef} type="file" hidden accept="image/gif,image/png,image/jpeg,video/mp4,video/webm"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) send(file)
          }} />

        {textOpen && (
          <div className="qa-text open">
            <textarea className="fld min-h-[110px]" autoFocus placeholder="Текст фанта"
              value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn btn-p mt-3" disabled={busy || !text.trim()} onClick={() => send(null, text.trim())}>
              {busy ? 'Добавляю…' : 'Добавить'}
            </button>
          </div>
        )}

        <p className="qa-hint">
          {drag ? 'Отпусти файл — добавлю в колоду' : 'Можно перетащить файл сюда или вставить из буфера (Ctrl+V)'}
          <br />По умолчанию: оба · 60 секунд · тепло · смелость 50
        </p>
      </section>
    </div>
  )
}