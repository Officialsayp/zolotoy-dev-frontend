"""Deterministic tests for artifact visibility; no network or real sleep."""
import unittest
from urllib.error import HTTPError

from wait_for_artifact import wait_for_artifact


class ArtifactVisibility(unittest.TestCase):
    def setUp(self):
        self.now = 0
        self.calls = 0

    def clock(self):
        return self.now

    def sleep(self, seconds):
        self.now += seconds

    def run_poll(self, responses, timeout=20):
        def fetch(_timeout):
            item = responses[min(self.calls, len(responses) - 1)]
            self.calls += 1
            if isinstance(item, Exception):
                raise item
            return {"artifacts": item}

        return wait_for_artifact(fetch, 123, "release", timeout=timeout,
                                 clock=self.clock, sleep=self.sleep)

    def test_delayed_visibility(self):
        self.run_poll([[], [{"id": 123, "name": "release", "expired": False}]])
        self.assertEqual(self.calls, 2)
        self.assertEqual(self.now, 2)

    def test_other_id_never_accepted(self):
        with self.assertRaisesRegex(RuntimeError, "not visible"):
            self.run_poll([[{"id": 456, "name": "release", "expired": False}]], 5)
        self.assertEqual(self.now, 5)

    def test_wrong_name_fails_immediately(self):
        with self.assertRaisesRegex(RuntimeError, "metadata"):
            self.run_poll([[{"id": 123, "name": "wrong", "expired": False}]])
        self.assertEqual(self.calls, 1)

    def test_expired_fails_immediately(self):
        with self.assertRaisesRegex(RuntimeError, "metadata"):
            self.run_poll([[{"id": 123, "name": "release", "expired": True}]])
        self.assertEqual(self.calls, 1)

    def test_transient_api_failure(self):
        self.run_poll([HTTPError("", 503, "", {}, None),
                       [{"id": 123, "name": "release", "expired": False}]])
        self.assertEqual(self.calls, 2)

    def test_permission_failure_not_retried(self):
        with self.assertRaisesRegex(RuntimeError, "HTTP 403"):
            self.run_poll([HTTPError("", 403, "", {}, None)])
        self.assertEqual(self.calls, 1)


if __name__ == "__main__":
    unittest.main()
