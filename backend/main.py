"""RESCUE360 local-only demonstration API. No external messaging or dispatch."""
import json
import os
import sqlite3
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, model_validator

DEMO_ONLY = True
DB_PATH = Path(os.environ.get("RESCUE360_DB", Path(__file__).with_name("rescue360.db")))
STATES = ("Pending", "Sent", "Received", "Acknowledged")
CONTACTS = {"family-demo": "Demo family contact", "coordinator-demo": "Demo coordinator"}


def now():
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def db():
    with sqlite3.connect(DB_PATH, timeout=10) as conn:
        conn.row_factory = sqlite3.Row
        yield conn


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS incidents (
            id TEXT PRIMARY KEY, payload TEXT NOT NULL, status TEXT NOT NULL,
            events TEXT NOT NULL, updated_at TEXT NOT NULL
        )""")


@asynccontextmanager
async def lifespan(app):
    init_db()
    yield


app = FastAPI(title="RESCUE360 Demo API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["https://localhost", "http://localhost", "capacitor://localhost"],
                   allow_methods=["GET", "POST", "PATCH"], allow_headers=["Content-Type"])


class Location(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quality: Literal["fresh", "stale", "missing"]
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    accuracy_m: float | None = Field(default=None, ge=0, le=10000)
    updated_at: datetime | None = None
    landmark: str = Field(default="", max_length=100)

    @model_validator(mode="after")
    def check_location(self):
        values = (self.latitude, self.longitude, self.accuracy_m, self.updated_at)
        if self.quality == "missing" and any(v is not None for v in values):
            raise ValueError("Missing location must not have coordinates or fix metadata")
        if self.quality != "missing" and any(v is None for v in values):
            raise ValueError("Known location must include coordinates, accuracy and time")
        return self


class Incident(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID
    source: Literal["manual", "sensor"]
    created_at: datetime
    location: Location
    recipient: Literal["family-demo", "coordinator-demo"]
    demo: Literal[True]
    peak_g: float | None = Field(default=None, ge=0, le=20)


class Transition(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["Received", "Acknowledged"]


def as_incident(row):
    payload = json.loads(row["payload"])
    return {**payload, "status": row["status"], "events": json.loads(row["events"]),
            "updated_at": row["updated_at"]}


@app.get("/api/health")
def health():
    return {"ok": True, "mode": "simulation", "live_dispatch": False}


@app.post("/api/incidents", status_code=200)
def submit(incident: Incident):
    payload = incident.model_dump(mode="json")
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    key = str(incident.id)
    with db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        existing = conn.execute("SELECT * FROM incidents WHERE id=?", (key,)).fetchone()
        if existing:
            if existing["payload"] != raw:
                raise HTTPException(409, "Incident ID already belongs to a different payload")
            return as_incident(existing)
        stamp = now()
        events = [{"status": "Sent", "at": stamp, "detail": "Demo server accepted the record"}]
        conn.execute("INSERT INTO incidents VALUES (?, ?, ?, ?, ?)",
                     (key, raw, "Sent", json.dumps(events), stamp))
        return as_incident(conn.execute("SELECT * FROM incidents WHERE id=?", (key,)).fetchone())


@app.get("/api/incidents")
def list_incidents():
    with db() as conn:
        return [as_incident(row) for row in conn.execute(
            "SELECT * FROM incidents ORDER BY updated_at DESC LIMIT 200")]


@app.get("/api/incidents/{incident_id}")
def get_incident(incident_id: UUID):
    with db() as conn:
        row = conn.execute("SELECT * FROM incidents WHERE id=?", (str(incident_id),)).fetchone()
        if row is None:
            raise HTTPException(404, "Unknown demo incident")
        return as_incident(row)


@app.patch("/api/incidents/{incident_id}/status")
def change_status(incident_id: UUID, transition: Transition):
    with db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM incidents WHERE id=?", (str(incident_id),)).fetchone()
        if row is None:
            raise HTTPException(404, "Unknown demo incident")
        current, desired = STATES.index(row["status"]), STATES.index(transition.status)
        if desired <= current:
            return as_incident(row)  # Idempotent repeated confirmation, no downgrade.
        if desired != current + 1:
            raise HTTPException(409, "Confirm receipt before acknowledging")
        stamp = now()
        events = json.loads(row["events"])
        events.append({"status": transition.status, "at": stamp,
                       "detail": "Mock recipient confirmed receipt" if transition.status == "Received"
                       else "Mock recipient acknowledged the alert"})
        conn.execute("UPDATE incidents SET status=?, events=?, updated_at=? WHERE id=?",
                     (transition.status, json.dumps(events), stamp, str(incident_id)))
        return as_incident(conn.execute("SELECT * FROM incidents WHERE id=?", (str(incident_id),)).fetchone())
