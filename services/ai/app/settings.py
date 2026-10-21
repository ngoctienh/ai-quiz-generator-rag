from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="services/ai/.env", extra="ignore")

    ollama_url: str = "http://127.0.0.1:11434"
    ollama_chat_model: str = "qwen2.5:7b"
    ollama_embed_model: str = "bge-m3"
    ollama_rerank_model: str = "qwen2.5:7b"
    qdrant_url: str = "http://127.0.0.1:6333"
    qdrant_collection: str = "edusmart_chunks"
    retrieval_limit: int = 5
    min_relevance_score: float = 0.25
    backend_api_key: str = ""


settings = Settings()
