"""Merge brokerage and reject-return migration branches.

Revision ID: h1i2j3k4l5m6
Revises: a8b9c0d1e2f3, g1b2c3d4e5f6
Create Date: 2026-12-26
"""

from typing import Sequence, Union


revision: str = "h1i2j3k4l5m6"
down_revision: tuple[str, str] = ("a8b9c0d1e2f3", "g1b2c3d4e5f6")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
