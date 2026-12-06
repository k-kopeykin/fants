import random

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from .models import Fantasy, GameSession, utcnow

HEATS = ["warm", "hot", "fire"]


def active_session(db: DbSession) -> GameSession | None:
    return db.scalar(
        select(GameSession)
        .where(GameSession.is_active == True)  # noqa: E712
        .order_by(GameSession.id.desc())
    )


def pick_next(db: DbSession, s: GameSession) -> Fantasy | None:
    """Случайный фант: режим + жар не выше текущего + адресат + смелость, без показанных и пропущенных."""
    excluded = set(s.shown_ids or []) | set(s.skipped_ids or [])
    max_heat = HEATS.index(s.heat)
    candidates = db.scalars(
        select(Fantasy).where(
            Fantasy.mode == s.mode,
            Fantasy.boldness <= s.boldness,
            Fantasy.target.in_([s.turn, "both"]),
        )
    ).all()
    pool = [f for f in candidates if HEATS.index(f.heat) <= max_heat and f.id not in excluded]
    return random.choice(pool) if pool else None


def start_session(db: DbSession, mode: str, boldness: int) -> GameSession:
    old = active_session(db)
    if old:
        old.is_active = False
    s = GameSession(mode=mode, boldness=boldness, turn=random.choice(["m", "f"]))
    db.add(s)
    db.flush()
    nxt = pick_next(db, s)
    s.current_fantasy_id = nxt.id if nxt else None
    db.commit()
    db.refresh(s)
    return s


def advance(db: DbSession, s: GameSession, done: bool) -> GameSession:
    fid = s.current_fantasy_id
    if fid is not None:
        if done:
            s.shown_ids = [*(s.shown_ids or []), fid]
            s.done_count += 1
            s.turn = "f" if s.turn == "m" else "m"
        else:
            s.skipped_ids = [*(s.skipped_ids or []), fid]
            s.skip_count += 1
    nxt = pick_next(db, s)
    s.current_fantasy_id = nxt.id if nxt else None
    db.commit()
    return s


def set_heat(db: DbSession, s: GameSession, heat: str) -> GameSession:
    s.heat = heat
    if s.current_fantasy_id is None:
        nxt = pick_next(db, s)
        s.current_fantasy_id = nxt.id if nxt else None
    db.commit()
    return s


def clear_skipped(db: DbSession, s: GameSession) -> GameSession:
    s.skipped_ids = []
    if s.current_fantasy_id is None:
        nxt = pick_next(db, s)
        s.current_fantasy_id = nxt.id if nxt else None
    db.commit()
    return s


def stop_session(db: DbSession, s: GameSession) -> dict:
    summary = {
        "mode": s.mode,
        "done": s.done_count,
        "skipped": s.skip_count,
        "heat": s.heat,
        "duration_seconds": int((utcnow() - s.started_at).total_seconds()),
    }
    s.is_active = False
    db.commit()
    return summary