import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import photo


@pytest.fixture(autouse=True)
def _stub_warm(monkeypatch):
    monkeypatch.setattr(photo, "warm", lambda: None)
