"""Application settings loaded from environment variables or a local .env file."""

from functools import lru_cache
from typing import Literal
from urllib.parse import parse_qs, urlsplit

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: Literal["development", "production"]
    database_url: str
    jwt_secret: SecretStr
    jwt_expire_minutes: int = Field(default=480, gt=0, le=1440)
    cors_origins: str

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.app_env != "production":
            return self

        errors: list[str] = []
        secret = self.jwt_secret.get_secret_value()
        if (
            len(secret) < 32
            or "change-this" in secret.lower()
            or "replace-with" in secret.lower()
            or "development" in secret.lower()
        ):
            errors.append("JWT_SECRET must be a non-placeholder value of at least 32 characters")

        database = urlsplit(self.database_url)
        if database.scheme not in {"postgresql", "postgresql+psycopg"}:
            errors.append("DATABASE_URL must use PostgreSQL in production")
        if database.hostname in {"localhost", "127.0.0.1", "::1"}:
            errors.append("DATABASE_URL must not point to localhost in production")
        if database.password in {"change-me", "password"}:
            errors.append("DATABASE_URL must not use a placeholder password")
        ssl_mode = parse_qs(database.query).get("sslmode", [""])[0]
        if ssl_mode not in {"require", "verify-ca", "verify-full"}:
            errors.append("DATABASE_URL must require TLS using sslmode")

        origins = self.cors_origin_list
        if not origins:
            errors.append("CORS_ORIGINS must contain at least one HTTPS origin")
        for origin in origins:
            parsed = urlsplit(origin)
            if (
                parsed.scheme != "https"
                or not parsed.netloc
                or parsed.path not in {"", "/"}
                or parsed.query
                or parsed.fragment
            ):
                errors.append("Every production CORS origin must be an HTTPS origin")
                break

        if errors:
            raise ValueError("; ".join(errors))
        return self


@lru_cache
def get_settings() -> Settings:
    """Reuse one validated settings object instead of re-reading the environment."""
    return Settings()
