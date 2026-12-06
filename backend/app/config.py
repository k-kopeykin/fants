import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("FANTY_DATA_DIR", BASE_DIR / "data"))
UPLOAD_DIR = DATA_DIR / "uploads"
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DATA_DIR / 'fanty.db'}")

PIN = os.getenv("FANTY_PIN", "")                      # пусто = без замка (локальная разработка)
SECRET = os.getenv("FANTY_SECRET", "dev-secret-change-me")
COOKIE_NAME = "fanty_auth"
COOKIE_MAX_AGE = 60 * 60 * 24 * 30                    # 30 дней
COOKIE_SECURE = os.getenv("FANTY_SECURE_COOKIES", "0") == "1"

MAX_MEDIA_BYTES = 10 * 1024 * 1024
ALLOWED_MEDIA = {
    "gif": "image", "png": "image", "jpg": "image", "jpeg": "image",
    "mp4": "video", "webm": "video",
}