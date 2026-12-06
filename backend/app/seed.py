import csv
import hashlib
import shutil
import uuid
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session as DbSession

from .config import UPLOAD_DIR
from .models import Fantasy

SEED = [
    # разговоры
    ("talk", "Расскажи, какое наше свидание ты считаешь идеальным — и почему именно оно.", "both", 0, "warm", 20),
    ("talk", "Говори мне комплименты целую минуту, не повторяясь и не останавливаясь.", "both", 60, "warm", 25),
    ("talk", "Вспомни момент, когда ты впервые понял, что я тебе нравлюсь. Расскажи подробно.", "m", 0, "warm", 30),
    ("talk", "Расскажи, что я делаю такого, от чего у тебя внутри всё переворачивается.", "f", 0, "warm", 30),
    ("talk", "Задай мне вопрос, который давно хотел(а) задать, но не решался(ась).", "both", 0, "hot", 45),
    ("talk", "Опиши наш первый поцелуй так, будто это сцена из фильма. Минута, без пауз.", "both", 60, "hot", 50),
    ("talk", "Признайся, в чём ты мне по-доброму завидуешь.", "m", 0, "hot", 55),
    ("talk", "Какой мой взгляд ты помнишь лучше всего? Покажи, как это было.", "f", 0, "hot", 55),
    ("talk", "Расскажи свою самую смелую фантазию со мной. Шёпотом.", "both", 0, "fire", 75),
    ("talk", "Что ты хочешь, чтобы я сделал(а) прямо сейчас, но стесняешься попросить?", "both", 0, "fire", 85),
    # действия
    ("action", "Обними меня со спины и стой так, пока не досчитаю до шестидесяти.", "both", 60, "warm", 20),
    ("action", "Сделай мне массаж плеч — одну минуту, не отвлекаясь.", "both", 60, "warm", 25),
    ("action", "Поцелуй меня в щёку — нежно, как в самый первый раз.", "m", 30, "warm", 30),
    ("action", "Проведи пальцем по моей ладони — медленно, не разрывая касание.", "f", 30, "warm", 30),
    ("action", "Станцуй для меня медленный танец — без музыки, только взгляд.", "both", 60, "hot", 45),
    ("action", "Шепни мне на ухо комплимент так, чтобы я почувствовал(а) твоё дыхание.", "both", 60, "hot", 50),
    ("action", "Целуй мою шею медленно, пока не закончится таймер.", "m", 90, "hot", 55),
    ("action", "Смотри мне в глаза, не отрываясь, всю минуту. Кто улыбнулся — тот выполняет следующий фант.", "f", 60, "hot", 55),
    ("action", "Поцелуй меня так, будто мы не виделись месяц.", "both", 60, "fire", 75),
    ("action", "Две минуты — только поцелуи и объятия. Всё остальное подождёт.", "both", 120, "fire", 90),
]


def seed_if_empty(db: DbSession) -> None:
    if db.scalar(select(func.count(Fantasy.id))):
        return
    for position, (mode, text, target, timer, heat, bold) in enumerate(SEED):
        db.add(Fantasy(
            mode=mode, description=text, target=target, timer_seconds=timer,
            heat=heat, boldness=bold, position=position, is_new=False,
        ))
    db.commit()


def import_legacy(db: DbSession, csv_path: Path, uploads_dir: Path | None = None) -> int:
    """Старая колода: гифки → действия; flirt/prelude → разговоры; intimacy → действия."""
    count = 0
    with csv_path.open(encoding="utf-8-sig", newline="") as fh:
        for position, row in enumerate(csv.DictReader(fh)):
            description = (row.get("description") or "").strip()
            media_name = (row.get("media_filename") or "").strip()
            media_type = None
            new_name = None
            digest = None
            if media_name and uploads_dir and (uploads_dir / media_name).is_file():
                data = (uploads_dir / media_name).read_bytes()
                digest = hashlib.sha256(data).hexdigest()
                if db.scalar(select(Fantasy).where(Fantasy.file_hash == digest)):
                    continue
                ext = media_name.rsplit(".", 1)[-1].lower()
                new_name = f"{uuid.uuid4().hex}.{ext}"
                shutil.copyfile(uploads_dir / media_name, UPLOAD_DIR / new_name)
                media_type = "video" if ext in ("mp4", "webm") else "image"
            if not description and not new_name:
                continue
            category = (row.get("category") or "").strip()
            mode = "action" if (new_name or category == "intimacy") else "talk"
            heat = (row.get("temperature") or "warm").strip()
            heat = heat if heat in ("warm", "hot", "fire") else "warm"
            target = (row.get("target_gender") or "both").strip()
            target = target if target in ("m", "f", "both") else "both"
            try:
                timer = int(row.get("timer_seconds") or 60)
            except ValueError:
                timer = 60
            try:
                bold = int(row.get("boldness") or 50)
            except ValueError:
                bold = 50
            db.add(Fantasy(
                mode=mode, description=description, media_filename=new_name,
                media_type=media_type, file_hash=digest, target=target,
                timer_seconds=timer, heat=heat, boldness=max(0, min(100, bold)),
                position=1000 + position, is_new=False,
            ))
            count += 1
    db.commit()
    return count


if __name__ == "__main__":
    import sys

    from .database import Base, SessionLocal, engine

    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if len(sys.argv) >= 2:
            uploads = Path(sys.argv[2]) if len(sys.argv) > 2 else None
            print(f"Импортировано: {import_legacy(db, Path(sys.argv[1]), uploads)}")
        else:
            seed_if_empty(db)
            print("Демо-колода готова")