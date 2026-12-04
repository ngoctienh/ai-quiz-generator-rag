from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(ROOT / '.env'), extra='ignore')

    gemini_api_key: str = ''
    gemini_model: str = 'gemini-3.5-flash-lite'
    # Mỗi tài liệu có File Search store riêng để không truy xuất nhầm môn học.
    gemini_store_db: str = str(ROOT / 'data' / 'gemini_stores.sqlite3')
    gemini_poll_timeout: int = 240
    backend_api_key: str = ''


settings = Settings()
