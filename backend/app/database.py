"""SQLAlchemy base, PostgreSQL engine, and request-scoped database sessions."""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """Parent class that collects ORM table definitions for migrations."""

    pass


engine = create_engine(get_settings().database_url, pool_pre_ping=True)
# Keep loaded ORM records usable after commit; API handlers build responses afterward.
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """Yield one session per request and close it when the request finishes."""
    with SessionLocal() as session:
        yield session
