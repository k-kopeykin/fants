from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Mode = Literal["talk", "action"]
Heat = Literal["warm", "hot", "fire"]
Target = Literal["m", "f", "both"]


class FantasyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    mode: Mode
    description: str
    media_filename: str | None
    media_type: str | None
    target: Target
    timer_seconds: int
    heat: Heat
    boldness: int
    position: int
    is_new: bool
    created_at: datetime


class FantasyUpdate(BaseModel):
    description: str = Field("", max_length=500)
    mode: Mode = "talk"
    target: Target = "both"
    timer_seconds: int = Field(60, ge=0, le=600)
    heat: Heat = "warm"
    boldness: int = Field(50, ge=0, le=100)


class BulkMode(BaseModel):
    ids: list[int]
    mode: Mode


class BulkDelete(BaseModel):
    ids: list[int]


class ReorderIn(BaseModel):
    ids: list[int]


class StartIn(BaseModel):
    mode: Mode = "action"
    boldness: int = Field(50, ge=0, le=100)


class HeatIn(BaseModel):
    heat: Heat


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    mode: Mode
    boldness: int
    heat: Heat
    turn: str
    current_fantasy_id: int | None
    done_count: int
    skip_count: int
    is_active: bool
    started_at: datetime


class GameState(BaseModel):
    session: SessionOut | None
    fantasy: FantasyOut | None


class PinIn(BaseModel):
    pin: str = Field(..., min_length=1, max_length=32)