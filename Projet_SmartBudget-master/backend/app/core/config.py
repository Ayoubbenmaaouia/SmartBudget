from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "SmartBudget API"
    database_url: str = "postgresql+psycopg://smartbudget:smartbudget@localhost:5432/smartbudget"

    jwt_secret: str = "change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7

    # Comma-separated list; "*" is fine for local dev (mobile apps don't send Origin anyway)
    cors_origins: str = "*"

    # Receipt scan (US11). Without a key the scan still works with local rules only.
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_base_url: str = "https://api.groq.com/openai/v1"
    groq_timeout_seconds: float = 15.0
    scan_max_upload_mb: int = 10
    # Dev only: when set, every scan saves the photo, the OCR readings and the AI answer there
    # (local folder, git-ignored) to debug a wrong result. Leave empty in production.
    scan_debug_dir: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
