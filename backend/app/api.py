import hashlib
import hmac
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from . import config, game
from .database import get_db
from .models import Fantasy
from .schemas import (
    BulkDelete, BulkMode, FantasyOut, FantasyUpdate, GameState,
    HeatIn, PinIn, ReorderIn, SessionOut, StartIn,
)


def _auth_token() -> str:
    return hmac.new(config.SECRET.encode(), config.PIN.encode(), hashlib.sha256).hexdigest()


def require_auth(request: Request) -> None:
    if not config.PIN:
        return
    if request.cookies.get(config.COOKIE_NAME) != _auth_token():
        raise HTTPException(status_code=401, detail="Требуется PIN")


auth_router = APIRouter(prefix="/auth", tags=["auth"])
router = APIRouter(dependencies=[Depends(require_auth)])


@auth_router.get("/status")
def auth_status(request: Request):
    authorized = (not config.PIN) or request.cookies.get(config.COOKIE_NAME) == _auth_token()
    return {"locked": bool(config.PIN), "authorized": authorized}


@auth_router.post("/login")
def login(payload: PinIn, response: Response):
    if not config.PIN:
        return {"ok": True, "locked": False}
    if not hmac.compare_digest(payload.pin, config.PIN):
        raise HTTPException(status_code=403, detail="Неверный PIN")
    response.set_cookie(
        config.COOKIE_NAME, _auth_token(),
        max_age=config.COOKIE_MAX_AGE, httponly=True,
        samesite="lax", secure=config.COOKIE_SECURE,
    )
    return {"ok": True}


@auth_router.post("/logout")
def logout(response: Response):
    response.delete_cookie(config.COOKIE_NAME)
    return {"ok": True}


@auth_router.get("/health")
def health():
    return {"ok": True}


# ---------- медиа ----------

async def _read_media(file: UploadFile) -> tuple[bytes, str, str, str]:
    name = file.filename or ""
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in config.ALLOWED_MEDIA:
        raise HTTPException(status_code=400, detail="Формат не поддерживается")
    data = await file.read()
    if len(data) > config.MAX_MEDIA_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 10 МБ")
    return data, ext, config.ALLOWED_MEDIA[ext], hashlib.sha256(data).hexdigest()


def _write_media(data: bytes, ext: str) -> str:
    filename = f"{uuid.uuid4().hex}.{ext}"
    (config.UPLOAD_DIR / filename).write_bytes(data)
    return filename


def _remove_file(name: str | None) -> None:
    if not name:
        return
    path = config.UPLOAD_DIR / name
    if path.is_file():
        path.unlink()


def _next_position(db: DbSession) -> int:
    current_min = db.scalar(select(func.min(Fantasy.position)))
    return (current_min if current_min is not None else 0) - 1


def _out(f: Fantasy) -> FantasyOut:
    return FantasyOut.model_validate(f)


def _state(db: DbSession, s) -> GameState:
    f = db.get(Fantasy, s.current_fantasy_id) if s and s.current_fantasy_id else None
    return GameState(
        session=SessionOut.model_validate(s) if s else None,
        fantasy=_out(f) if f else None,
    )


def _get_fantasy(db: DbSession, fid: int) -> Fantasy:
    f = db.get(Fantasy, fid)
    if not f:
        raise HTTPException(status_code=404, detail="Фант не найден")
    return f


def _repair_current(db: DbSession) -> None:
    s = game.active_session(db)
    if s and s.current_fantasy_id is None:
        nxt = game.pick_next(db, s)
        s.current_fantasy_id = nxt.id if nxt else None
        db.commit()


# ---------- фанты ----------

@router.get("/fantasies", response_model=list[FantasyOut])
def list_fantasies(
    q: str = "",
    mode: str | None = None,
    heat: str | None = None,
    target: str | None = None,
    media: str | None = None,
    sort: str = "new",
    db: DbSession = Depends(get_db),
):
    stmt = select(Fantasy)
    if q.strip():
        stmt = stmt.where(Fantasy.description.ilike(f"%{q.strip()}%"))
    if mode in ("talk", "action"):
        stmt = stmt.where(Fantasy.mode == mode)
    if heat in game.HEATS:
        stmt = stmt.where(Fantasy.heat == heat)
    if target in ("m", "f", "both"):
        stmt = stmt.where(Fantasy.target == target)
    if media == "with":
        stmt = stmt.where(Fantasy.media_filename.is_not(None))
    elif media == "without":
        stmt = stmt.where(Fantasy.media_filename.is_(None))
    order = {
        "new": Fantasy.created_at.desc(),
        "bold_asc": Fantasy.boldness.asc(),
        "bold_desc": Fantasy.boldness.desc(),
        "manual": Fantasy.position.asc(),
    }.get(sort, Fantasy.created_at.desc())
    return [_out(f) for f in db.scalars(stmt.order_by(order))]


@router.post("/fantasies/quick")
async def quick_create(
    media: UploadFile | None = File(None),
    description: str = Form(""),
    db: DbSession = Depends(get_db),
):
    """Два тапа: файл или текст — и фант в колоде. Дефолты: оба / 60 сек / тепло / 50."""
    description = description.strip()
    if media and media.filename:
        data, ext, media_type, digest = await _read_media(media)
        existing = db.scalar(select(Fantasy).where(Fantasy.file_hash == digest))
        if existing:
            return {"duplicate": True, "fantasy": _out(existing)}
        filename = _write_media(data, ext)
        f = Fantasy(
            mode="action", description=description, media_filename=filename,
            media_type=media_type, file_hash=digest, target="both",
            timer_seconds=60, heat="warm", boldness=50,
            position=_next_position(db), is_new=True,
        )
    elif description:
        f = Fantasy(
            mode="talk", description=description, target="both",
            timer_seconds=60, heat="warm", boldness=50,
            position=_next_position(db), is_new=True,
        )
    else:
        raise HTTPException(status_code=400, detail="Добавь файл или текст")
    db.add(f)
    db.commit()
    db.refresh(f)
    _repair_current(db)
    return {"duplicate": False, "fantasy": _out(f)}


@router.put("/fantasies/{fid}", response_model=FantasyOut)
def update_fantasy(fid: int, payload: FantasyUpdate, db: DbSession = Depends(get_db)):
    f = _get_fantasy(db, fid)
    if not payload.description.strip() and not f.media_filename:
        raise HTTPException(status_code=400, detail="Нужен текст или медиа")
    for key, value in payload.model_dump().items():
        setattr(f, key, value)
    f.is_new = False
    db.commit()
    db.refresh(f)
    return _out(f)


@router.delete("/fantasies/{fid}")
def delete_fantasy(fid: int, db: DbSession = Depends(get_db)):
    f = _get_fantasy(db, fid)
    _remove_file(f.media_filename)
    s = game.active_session(db)
    if s and s.current_fantasy_id == fid:
        s.current_fantasy_id = None
    db.delete(f)
    db.commit()
    _repair_current(db)
    return {"ok": True}


@router.post("/fantasies/{fid}/media", response_model=FantasyOut)
async def replace_media(fid: int, media: UploadFile = File(...), db: DbSession = Depends(get_db)):
    f = _get_fantasy(db, fid)
    data, ext, media_type, digest = await _read_media(media)
    _remove_file(f.media_filename)
    f.media_filename = _write_media(data, ext)
    f.media_type = media_type
    f.file_hash = digest
    f.is_new = False
    db.commit()
    db.refresh(f)
    return _out(f)


@router.delete("/fantasies/{fid}/media", response_model=FantasyOut)
def remove_media(fid: int, db: DbSession = Depends(get_db)):
    f = _get_fantasy(db, fid)
    if not f.description.strip():
        raise HTTPException(status_code=400, detail="Нельзя убрать медиа у фанта без текста")
    _remove_file(f.media_filename)
    f.media_filename = None
    f.media_type = None
    f.file_hash = None
    db.commit()
    db.refresh(f)
    return _out(f)


@router.post("/fantasies/bulk/mode")
def bulk_mode(payload: BulkMode, db: DbSession = Depends(get_db)):
    for f in db.scalars(select(Fantasy).where(Fantasy.id.in_(payload.ids))):
        f.mode = payload.mode
    db.commit()
    return {"ok": True, "count": len(payload.ids)}


@router.post("/fantasies/bulk/delete")
def bulk_delete(payload: BulkDelete, db: DbSession = Depends(get_db)):
    s = game.active_session(db)
    for f in db.scalars(select(Fantasy).where(Fantasy.id.in_(payload.ids))):
        _remove_file(f.media_filename)
        if s and s.current_fantasy_id == f.id:
            s.current_fantasy_id = None
        db.delete(f)
    db.commit()
    _repair_current(db)
    return {"ok": True, "count": len(payload.ids)}


@router.post("/fantasies/reorder")
def reorder(payload: ReorderIn, db: DbSession = Depends(get_db)):
    for index, fid in enumerate(payload.ids):
        f = db.get(Fantasy, fid)
        if f:
            f.position = index
    db.commit()
    return {"ok": True}


# ---------- игра ----------

@router.post("/game/start", response_model=GameState)
def start(payload: StartIn, db: DbSession = Depends(get_db)):
    s = game.start_session(db, payload.mode, payload.boldness)
    return _state(db, s)


@router.get("/game", response_model=GameState)
def current_state(db: DbSession = Depends(get_db)):
    return _state(db, game.active_session(db))


def _require_session(db: DbSession):
    s = game.active_session(db)
    if not s:
        raise HTTPException(status_code=404, detail="Нет активной игры")
    return s


@router.post("/game/done", response_model=GameState)
def done(db: DbSession = Depends(get_db)):
    return _state(db, game.advance(db, _require_session(db), done=True))


@router.post("/game/skip", response_model=GameState)
def skip(db: DbSession = Depends(get_db)):
    return _state(db, game.advance(db, _require_session(db), done=False))


@router.post("/game/heat", response_model=GameState)
def heat(payload: HeatIn, db: DbSession = Depends(get_db)):
    return _state(db, game.set_heat(db, _require_session(db), payload.heat))


@router.post("/game/switch", response_model=GameState)
def switch_mode(db: DbSession = Depends(get_db)):
    s = _require_session(db)
    new_mode = "talk" if s.mode == "action" else "action"
    return _state(db, game.start_session(db, new_mode, s.boldness))


@router.post("/game/clear-skipped", response_model=GameState)
def clear_skipped(db: DbSession = Depends(get_db)):
    return _state(db, game.clear_skipped(db, _require_session(db)))


@router.post("/game/stop")
def stop(db: DbSession = Depends(get_db)):
    return game.stop_session(db, _require_session(db))