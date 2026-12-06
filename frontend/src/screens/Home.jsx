import { boldLabel, MODES } from '../lib'
import { Icon } from '../ui'

export default function Home({ mode, setMode, bold, setBold, counts, hasActive, onStart, onResume, onDeck, onQuick }) {
  return (
    <main className="screen">
      <h1 className="hero">Фанты <em>для двоих</em></h1>
      <p className="sub mb-5">Выберите обстановку — и начните игру</p>

      <div className="mb-4 grid grid-cols-2 gap-3">
        {Object.entries(MODES).map(([id, m]) => (
          <button key={id} className={`mode-card ${id} ${mode === id ? 'sel' : ''}`}
            aria-pressed={mode === id} onClick={() => setMode(id)}>
            <span className="cnt">{counts[id]}</span>
            <span className="mi"><Icon name={m.icon} size={22} /></span>
            <b className="relative block text-base font-extrabold">{m.label}</b>
            <span className="relative mt-1 block text-xs text-[var(--mut)]">{m.sub}</span>
          </button>
        ))}
      </div>

      <section className="slider-card mb-4">
        <div className="mb-3 flex items-baseline justify-between">
          <b className="text-sm">Уровень смелости</b>
          <span className="font-disp text-[13px] font-bold text-[var(--amber)]">{boldLabel(bold)} · {bold}</span>
        </div>
        <input type="range" min="0" max="100" step="1" value={bold} onChange={(e) => setBold(Number(e.target.value))} />
      </section>

      <button className="btn btn-p" onClick={onStart}><Icon name="bolt" />Начать игру</button>
      {hasActive && (
        <button className="btn btn-s mt-3" onClick={onResume}><Icon name="refresh" />Продолжить текущую</button>
      )}

      <div className="mt-3 grid grid-cols-2 gap-3">
        <button className="btn btn-s !mt-0" onClick={onDeck}>Колода</button>
        <button className="btn btn-s !mt-0" onClick={onQuick}>+ Фант</button>
      </div>

      <p className="mt-5 text-center text-[13px] text-[var(--mut)]">
        {counts.talk} разговоров · {counts.action} действий в колоде
      </p>
    </main>
  )
}