import { useRef, useState } from 'react'
import { exportDeck, importDeck } from '../backup.js'

export default function Settings({ open, onClose, sound, setSound, counts, installEvt, onInstalled, notify, onBump }) {
  const fileRef = useRef(null)
  const [busy, setBusy] = useState('')
  const [progress, setProgress] = useState(null)

  if (!open) return null

  const total = counts.talk + counts.action
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  async function doExport() {
    setBusy('export')
    setProgress({ done: 0, total: 1 })
    try {
      const n = await exportDeck((done, all) => setProgress({ done, total: all }))
      notify(`Бэкап сохранён: ${n}`)
    } catch (e) { notify(e.message) }
    finally { setBusy(''); setProgress(null) }
  }

  async function doImport(file) {
    setBusy('import')
    setProgress({ done: 0, total: 1 })
    try {
      const n = await importDeck(file, (done, all) => setProgress({ done, total: all }))
      notify(`Восстановлено: ${n}`)
      onBump()
    } catch (e) { notify(e.message) }
    finally { setBusy(''); setProgress(null) }
  }

  async function install() {
    if (!installEvt) return
    installEvt.prompt()
    try { await installEvt.userChoice } catch { /* окно закрыто */ }
    onInstalled()
  }

  function resetUi() {
    for (const key of ['fanty.mode', 'fanty.bold', 'fanty.sound', 'fanty.views']) {
      try { localStorage.removeItem(key) } catch { /* ignore */ }
    }
    setSound(true)
    notify('Настройки интерфейса сброшены')
  }

  return (
    <div className="overlay open" onClick={onClose}>
      <section className="sheet editor-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3>Настройки</h3>
          <button className="ibtn" onClick={onClose}>×</button>
        </div>

        <div className="set-section">
          <h4>Игра</h4>
          <div className="set-row">
            <span className="txt2">
              <b>Звук и вибрация</b>
              <span>Только в режиме «Действия»; разговоры всегда тихие</span>
            </span>
            <button className={`switch ${sound ? 'on' : ''}`} aria-pressed={sound}
              title={sound ? 'Выключить' : 'Включить'} onClick={() => setSound(!sound)}><i /></button>
          </div>
        </div>

        <div className="set-section">
          <h4>Приложение</h4>
          {installEvt ? (
            <button className="btn btn-p" onClick={install}>Установить на телефон</button>
          ) : (
            <div className="set-row">
              <span className="txt2">
                <b>Установка</b>
                <span>Android: меню браузера → «Установить приложение». iPhone: «Поделиться» → «На экран Домой». После установки гифки можно отправлять в Fanty через «Поделиться».</span>
              </span>
            </div>
          )}
        </div>

        <div className="set-section">
          <h4>Колода</h4>
          <div className="stat-grid">
            <div className="stat"><b>{counts.talk}</b><span>разговоров</span></div>
            <div className="stat"><b>{counts.action}</b><span>действий</span></div>
            <div className="stat"><b>{total}</b><span>всего</span></div>
          </div>
        </div>

        <div className="set-section">
          <h4>Бэкап</h4>
          <button className="btn btn-s" disabled={!!busy} onClick={doExport}>
            {busy === 'export' ? 'Собираю файл…' : 'Скачать бэкап (тексты + медиа)'}
          </button>
          <button className="btn btn-s mt-2" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            {busy === 'import' ? 'Восстанавливаю…' : 'Восстановить из файла'}
          </button>
          <input ref={fileRef} type="file" hidden accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) doImport(file)
            }} />
          {progress && (
            <>
              <div className="progress"><i style={{ width: `${pct}%` }} /></div>
              <p className="qa-hint">{progress.done} из {progress.total}</p>
            </>
          )}
          <p className="qa-hint">Восстановление добавляет фанты в текущую колоду; одинаковые файлы пропускаются.</p>
        </div>

        <div className="set-section">
          <h4>Сброс</h4>
          <button className="btn btn-s !text-[var(--danger)]" disabled={!!busy} onClick={resetUi}>
            Сбросить настройки интерфейса
          </button>
          <p className="qa-hint">Режим, смелость, звук и сохранённые виды. Колода не затрагивается.</p>
        </div>
      </section>
    </div>
  )
}