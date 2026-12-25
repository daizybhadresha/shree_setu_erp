import pytest
from pydantic import ValidationError

from app.config import Settings


def production_settings(**overrides: str) -> Settings:
    values = {
        "app_env": "production",
        "database_url": "postgresql+psycopg://erp:secure-password@db.example.com:5432/erp?sslmode=verify-full",
        "jwt_secret": "nY4v7G0m2Q9x5R1s8D3k6P0a4W7c1F9h",
        "cors_origins": "https://erp.example.com",
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)


def test_accepts_secure_production_settings() -> None:
    settings = production_settings()

    assert settings.app_env == "production"
    assert settings.cors_origin_list == ["https://erp.example.com"]


@pytest.mark.parametrize(
    ("field", "value", "message"),
    [
        ("jwt_secret", "replace-with-a-random-secret-at-least-32-characters", "JWT_SECRET"),
        ("database_url", "postgresql+psycopg://erp:password@localhost/erp?sslmode=disable", "localhost"),
        ("cors_origins", "http://erp.example.com", "HTTPS"),
    ],
)
def test_rejects_unsafe_production_settings(field: str, value: str, message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        production_settings(**{field: value})


def test_requires_environment_mode(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("APP_ENV", raising=False)
    with pytest.raises(ValidationError, match="app_env"):
        Settings(
            _env_file=None,
            database_url="postgresql+psycopg://erp:secret@db.example.com/erp",
            jwt_secret="nY4v7G0m2Q9x5R1s8D3k6P0a4W7c1F9h",
            cors_origins="https://erp.example.com",
        )
