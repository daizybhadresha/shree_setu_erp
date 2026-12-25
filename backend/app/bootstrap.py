"""Create the first organisation, administrator, and default factory."""

import re
import sys

from pydantic import EmailStr, SecretStr, TypeAdapter
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Factory, Item, ItemCategory, Organisation, User
from app.security import hash_password


class BootstrapSettings(BaseSettings):
    org_name: str = ""
    org_slug: str = ""
    admin_email: str = ""
    admin_name: str = ""
    admin_password: SecretStr = SecretStr("")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


def main() -> None:
    # These one-time tenant credentials may come from process env or a local .env file.
    bootstrap = BootstrapSettings()
    organisation_name = bootstrap.org_name.strip()
    organisation_slug = bootstrap.org_slug.strip().lower()
    admin_email = bootstrap.admin_email.strip().lower()
    admin_name = bootstrap.admin_name.strip()
    admin_password = bootstrap.admin_password.get_secret_value()
    missing = [
        name
        for name, value in (
            ("ORG_NAME", organisation_name),
            ("ORG_SLUG", organisation_slug),
            ("ADMIN_EMAIL", admin_email),
            ("ADMIN_NAME", admin_name),
            ("ADMIN_PASSWORD", admin_password),
        )
        if not value
    ]
    if missing:
        raise SystemExit(f"Missing required environment variables: {', '.join(missing)}")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,79}", organisation_slug):
        raise SystemExit("ORG_SLUG must be 2-80 lowercase letters, digits, or hyphens")
    if len(admin_password) < 12:
        raise SystemExit("ADMIN_PASSWORD must contain at least 12 characters")
    try:
        TypeAdapter(EmailStr).validate_python(admin_email)
    except ValueError as exc:
        raise SystemExit("ADMIN_EMAIL must be a valid email address") from exc

    with SessionLocal() as db:
        # Refuse to overwrite an existing tenant or create duplicate bootstrap data.
        if db.scalar(select(Organisation.id).where(Organisation.slug == organisation_slug)) is not None:
            raise SystemExit(f"Organisation slug already exists: {organisation_slug}")
        organisation = Organisation(name=organisation_name, slug=organisation_slug)
        db.add(organisation)
        db.flush()
        user = User(
            organisation_id=organisation.id,
            email=admin_email,
            display_name=admin_name,
            password_hash=hash_password(admin_password),
            role="admin",
            is_active=True,
        )
        db.add(user)
        db.flush()
        db.add(Factory(organisation_id=organisation.id, name="Main Factory", is_active=True))
        categories = [
            ItemCategory(
                organisation_id=organisation.id,
                name=name,
                is_active=True,
            )
            for name in ("Sarees", "Thread", "Raw Materials", "Accessories", "Packaging")
        ]
        db.add_all(categories)
        db.flush()
        sarees_category = next(category for category in categories if category.name == "Sarees")
        db.add(Item(
            organisation_id=organisation.id,
            name="Saree",
            category_id=sarees_category.id,
            base_uom="PCS",
            is_active=True,
        ))
        db.commit()
        print(f"Created organisation '{organisation.slug}' and initial administrator.")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Bootstrap failed: {exc}", file=sys.stderr)
        raise
