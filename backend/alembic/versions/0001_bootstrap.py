"""bootstrap migration baseline

Revision ID: 0001_bootstrap
Revises:
Create Date: 2026-12-27
"""
from typing import Sequence, Union

revision: str = "0001_bootstrap"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # The domain schema is introduced in the next revision. Keeping this
    # baseline lets the container entrypoint and Alembic wiring be verified
    # independently from the business schema.
    pass


def downgrade() -> None:
    pass
