import sys
import threading
import time
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from pi_harness import HEARTBEAT_SECONDS, Harness, MotorDriver


class RecordingDriver:
    def __init__(self, block=False, fail=False):
        self.turns = []
        self.releases = 0
        self.block = block
        self.fail = fail
        self.started = threading.Event()

    def quarter_turn(self, move, should_stop):
        self.turns.append(move)
        self.started.set()
        if self.fail:
            raise OSError("controller disconnected")
        while self.block and not should_stop():
            time.sleep(0.001)
        return not should_stop()

    def release(self):
        self.releases += 1


class HarnessTest(unittest.TestCase):
    def make_harness(self, **kwargs):
        driver = RecordingDriver(**kwargs)
        harness = Harness(driver, "dry-run")
        self.addCleanup(harness.close)
        return harness, driver

    def finish(self, harness):
        harness.worker.join(timeout=2)
        self.assertFalse(harness.worker.is_alive())
        return harness.status("owner")["job"]

    def test_runs_quarter_turns_and_releases_motors(self):
        harness, driver = self.make_harness()
        harness.start("owner", 0, ["R2", "U'"])
        job = self.finish(harness)
        self.assertEqual(driver.turns, ["R", "R", "U'"])
        self.assertEqual(driver.releases, 4)
        self.assertEqual((job["state"], job["completed"]), ("complete", 2))

    def test_stop_releases_motors_without_completing_the_turn(self):
        harness, driver = self.make_harness(block=True)
        harness.start("owner", 0, ["R2", "U"])
        self.assertTrue(driver.started.wait(2))
        with self.assertRaises(RuntimeError):
            harness.start("other", 1, ["F"])
        harness.stop(1)
        job = self.finish(harness)
        self.assertEqual((job["state"], job["completed"]), ("stopped", 0))
        self.assertGreaterEqual(driver.releases, 1)
        with self.assertRaises(RuntimeError):
            harness.start("owner", 0, ["F"])

    def test_stops_after_losing_the_owning_browser(self):
        harness, driver = self.make_harness(block=True)
        harness.start("owner", 0, ["R"])
        self.assertTrue(driver.started.wait(2))
        with harness.lock:
            harness.last_heartbeat = time.monotonic() - HEARTBEAT_SECONDS - 1
        harness.status("other")
        job = self.finish(harness)
        self.assertEqual(job["state"], "stopped")
        self.assertIn("connection lost", job["error"])

    def test_controller_fault_requires_restart(self):
        harness, driver = self.make_harness(fail=True)
        with self.assertRaises(ValueError):
            harness.start("owner", 0, ["x"])
        harness.start("owner", 0, ["R"])
        job = self.finish(harness)
        self.assertEqual(job["state"], "fault")
        self.assertEqual(driver.releases, 1)
        with self.assertRaisesRegex(RuntimeError, "restart"):
            harness.start("owner", 1, ["U"])

    def test_hardware_adapter_uses_the_original_channels_and_steps(self):
        kits = {
            address: SimpleNamespace(stepper1=Mock(), stepper2=Mock())
            for address in (0x60, 0x61, 0x62)
        }
        modules = {
            "board": SimpleNamespace(I2C=lambda: object()),
            "adafruit_motor": SimpleNamespace(
                stepper=SimpleNamespace(DOUBLE=2, FORWARD=1, BACKWARD=0),
            ),
            "adafruit_motorkit": SimpleNamespace(MotorKit=lambda *, i2c, address: kits[address]),
        }
        with patch.dict(sys.modules, modules):
            driver = MotorDriver()
        self.assertTrue(driver.quarter_turn("R'", lambda: False))
        self.assertEqual(kits[0x61].stepper1.onestep.call_count, 51)
        kits[0x61].stepper1.onestep.assert_called_with(direction=0, style=2)
        kits[0x61].stepper2.onestep.assert_not_called()
        driver.release()
        for kit in kits.values():
            self.assertEqual(kit.stepper1.release.call_count, 2)
            self.assertEqual(kit.stepper2.release.call_count, 2)


if __name__ == "__main__":
    unittest.main()
