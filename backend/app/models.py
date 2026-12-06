from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Fantasy(Base):
    __tablename__ = "fantasies"

    id: Mapped[int] = mapped_column(primary_key=True)
    mode: Mapped[str] = mapped_column(String(10), default="talk", index=True)   # talk | action
    description: Mapped[str] = mapped_column(String(500), default="")
    media_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    media_type: Mapped[str | None] = mapped_column(String(10), nullable=True)   # image | video
    target: Mapped[str] = mapped_column(String(4), default="both")              # m | f | both
    timer_seconds: Mapped[int] = mapped_column(Integer, default=60)
    heat: Mapped[str] = mapped_column(String(4), default="warm")                # warm | hot | fire
    boldness: Mapped[int] = mapped_column(Integer, default=50)
    position: Mapped[int] = mapped_column(Integer, default=0)                   # ручной порядок
    is_new: Mapped[bool] = mapped_column(Boolean, default=True)                 # не редактировался
    file_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class GameSession(Base):
    __tablename__ = "game_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    mode: Mapped[str] = mapped_column(String(10), default="action")
    boldness: Mapped[int] = mapped_column(Integer, default=50)
    heat: Mapped[str] = mapped_column(String(4), default="warm")
    turn: Mapped[str] = mapped_column(String(4), default="m")
    current_fantasy_id: Mapped[int | None] = mapped_column(ForeignKey("fantasies.id"), nullable=True)
    shown_ids: Mapped[list] = mapped_column(JSON, default=list)
    skipped_ids: Mapped[list] = mapped_column(JSON, default=list)
    done_count: Mapped[int] = mapped_column(Integer, default=0)
    skip_count: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)