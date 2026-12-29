import tempfile
import unittest
from pathlib import Path
from uuid import uuid4
from fastapi import HTTPException
from backend import main

def sample(**kwargs):
    data = dict(id=str(uuid4()), source="sensor", created_at=main.now(), demo=True,
                recipient="family-demo", peak_g=4.2,
                location={"quality": "missing", "landmark": "Example milestone"})
    data.update(kwargs)
    return main.Incident(**data)

class IncidentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old = main.DB_PATH
        main.DB_PATH = Path(self.temp.name) / "test.db"
        main.init_db()

    def tearDown(self):
        main.DB_PATH = self.old
        self.temp.cleanup()

    def test_idempotent_retry(self):
        incident = sample()
        first = main.submit(incident)
        self.assertEqual(first, main.submit(incident))
        self.assertEqual(len(main.list_incidents()), 1)
        self.assertEqual(first["status"], "Sent")

    def test_transition_order_and_retry(self):
        incident = sample()
        main.submit(incident)
        with self.assertRaises(HTTPException) as ctx:
            main.change_status(incident.id, main.Transition(status="Acknowledged"))
        self.assertEqual(ctx.exception.status_code, 409)
        received = main.change_status(incident.id, main.Transition(status="Received"))
        self.assertEqual(received["status"], "Received")
        final = main.change_status(incident.id, main.Transition(status="Acknowledged"))
        self.assertEqual(final["status"], "Acknowledged")
        self.assertEqual(len(final["events"]), 3)
        self.assertEqual(main.submit(incident), final)
        self.assertEqual(main.change_status(incident.id, main.Transition(status="Received")), final)

    def test_conflicting_payload(self):
        record = sample()
        main.submit(record)
        with self.assertRaises(HTTPException) as ctx:
            main.submit(sample(id=str(record.id), source="manual"))
        self.assertEqual(ctx.exception.status_code, 409)

    def test_gps_validation(self):
        with self.assertRaises(ValueError):
            sample(location={"quality": "fresh"})
        with self.assertRaises(ValueError):
            sample(location={"quality": "missing", "latitude": 12})
        self.assertEqual(main.submit(sample())["location"]["quality"], "missing")

    def test_demo_only(self):
        with self.assertRaises(ValueError):
            sample(demo=False)

    def test_restart_keeps_data(self):
        record = sample()
        main.submit(record)
        main.init_db()
        self.assertEqual(main.get_incident(record.id)["status"], "Sent")

if __name__ == "__main__":
    unittest.main()
