"""Serve CubeSolvingBot and its local Raspberry Pi motor harness."""
import argparse
import functools
import json
import re
import signal
import threading
import time
from dataclasses import dataclass
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

BASE = "/CubeSolvingBot/"
CLIENT_ID = re.compile(r"[0-9a-f-]{36}")
MOVE = re.compile(r"[URFDLB][2']?")
HEARTBEAT_SECONDS = 4
STEPS_PER_QUARTER = 51

# The six channels and clockwise directions come from the original StringMove.py.
ROUTES = {
    "U": (0x60, 2), "R": (0x61, 1), "F": (0x62, 2),
    "D": (0x60, 1), "L": (0x61, 2), "B": (0x62, 1),
}


@dataclass
class Job:
    id: int
    owner: str
    moves: list[str]
    completed: int = 0
    state: str = "running"
    error: str = ""


class MotorDriver:
    """Use the original Motor HAT channel map without importing the legacy script."""

    def __init__(self):
        import board
        from adafruit_motor import stepper
        from adafruit_motorkit import MotorKit

        self.style = stepper.DOUBLE
        self.directions = {False: stepper.FORWARD, True: stepper.BACKWARD}
        bus = board.I2C()
        self.motors = {}
        try:
            for address in sorted({address for address, _ in ROUTES.values()}):
                kit = MotorKit(i2c=bus, address=address)
                self.motors[address, 1] = kit.stepper1
                self.motors[address, 2] = kit.stepper2
                kit.stepper1.release()
                kit.stepper2.release()
        except Exception:
            self.release()
            raise

    def quarter_turn(self, move, should_stop):
        motor = self.motors[ROUTES[move[0]]]
        direction = self.directions[move.endswith("'")]
        for _ in range(STEPS_PER_QUARTER):
            if should_stop():
                return False
            motor.onestep(direction=direction, style=self.style)
        return True

    def release(self):
        failure = None
        for motor in self.motors.values():
            try:
                motor.release()
            except Exception as error:
                failure = error
        if failure is not None:
            raise failure


class DryRunDriver:
    def quarter_turn(self, _move, should_stop):
        for _ in range(STEPS_PER_QUARTER):
            if should_stop():
                return False
            time.sleep(0.003)
        return True

    def release(self):
        pass


class Harness:
    def __init__(self, driver, mode):
        self.driver = driver
        self.mode = mode
        self.lock = threading.Lock()
        self.stop_event = threading.Event()
        self.job = None
        self.worker = None
        self.last_heartbeat = 0.0

    def status(self, client):
        with self.lock:
            job = None
            if self.job:
                if self.job.owner == client and self.job.state == "running":
                    self.last_heartbeat = time.monotonic()
                job = {
                    "id": self.job.id, "owned": self.job.owner == client,
                    "moves": list(self.job.moves), "completed": self.job.completed,
                    "state": self.job.state, "error": self.job.error,
                }
        return {
            "mode": self.mode, "job": job,
            "routes": {face: {"address": hex(address), "motor": motor}
                       for face, (address, motor) in ROUTES.items()},
            "stepsPerQuarter": STEPS_PER_QUARTER,
        }

    def start(self, client, expected, moves):
        if not isinstance(moves, list) or not 1 <= len(moves) <= 100 or any(
            not isinstance(move, str) or not MOVE.fullmatch(move) for move in moves
        ):
            raise ValueError("Use 1–100 space-separated moves such as R U R' U2.")

        with self.lock:
            latest = self.job.id if self.job else 0
            if self.job and self.job.state == "fault":
                raise RuntimeError("Fix the motor controller fault and restart the harness.")
            if latest != expected or (self.job and self.job.state in {"running", "stopping"}):
                raise RuntimeError("The harness state changed. Check the cube and confirm again.")
            self.job = Job(latest + 1, client, list(moves))
            self.last_heartbeat = time.monotonic()
            self.stop_event.clear()
            self.worker = threading.Thread(target=self._run, args=(self.job,), daemon=True)
            self.worker.start()

    def stop(self, expected=None):
        with self.lock:
            if self.job and self.job.state == "running" and (
                expected is None or expected == self.job.id
            ):
                self.job.state = "stopping"
                self.stop_event.set()

    def close(self):
        self.stop()
        if self.worker:
            self.worker.join()
        self.driver.release()

    def _should_stop(self):
        with self.lock:
            if time.monotonic() - self.last_heartbeat > HEARTBEAT_SECONDS:
                self.stop_event.set()
                self.job.state = "stopping"
                self.job.error = "Browser connection lost. Motors stopped."
            return self.stop_event.is_set()

    def _run(self, job):
        state, error = "complete", ""
        try:
            for move in job.moves:
                quarter = move[0] if move.endswith("2") else move
                for _ in range(2 if move.endswith("2") else 1):
                    if self._should_stop() or not self.driver.quarter_turn(quarter, self._should_stop):
                        state = "stopped"
                        return
                    self.driver.release()
                with self.lock:
                    job.completed += 1
        except Exception as failure:
            state, error = "fault", f"Motor controller error: {failure}"
        finally:
            try:
                self.driver.release()
            except Exception as failure:
                state, error = "fault", f"Could not release a motor: {failure}"
            with self.lock:
                job.state = state
                job.error = error or job.error


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, harness, directory, port, **kwargs):
        self.harness = harness
        self.root = Path(directory).resolve()
        self.allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        super().__init__(*args, directory=directory, **kwargs)

    def _host_ok(self):
        return self.headers.get("Host") in self.allowed_hosts

    def _reply(self, status, body):
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _client(self):
        value = self.headers.get("X-Harness-Client", "")
        if not CLIENT_ID.fullmatch(value):
            raise ValueError("Missing harness session ID.")
        return value

    def _asset(self, method):
        route = unquote(urlsplit(self.path).path)
        if not self._host_ok():
            self.send_error(HTTPStatus.FORBIDDEN)
        elif route in {"/", BASE.rstrip("/")}:
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", BASE + "#harness")
            self.end_headers()
        elif route.startswith(BASE):
            relative = route[len(BASE):]
            if not (self.root / relative).resolve().is_relative_to(self.root):
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            self.path = "/" + quote(relative, safe="/")
            method()
        else:
            self.send_error(HTTPStatus.NOT_FOUND)

    def list_directory(self, _path):
        self.send_error(HTTPStatus.NOT_FOUND)
        return None

    def log_request(self, code="-", size="-"):
        if self.path != BASE + "api/status" or code != 200:
            super().log_request(code, size)

    def do_HEAD(self):
        self._asset(super().do_HEAD)

    def do_GET(self):
        if self._host_ok() and self.path == BASE + "api/status":
            try:
                status = self.harness.status(self._client())
            except ValueError as error:
                self._reply(400, {"error": str(error)})
            else:
                self._reply(200, status)
        else:
            self._asset(super().do_GET)

    def do_POST(self):
        # Same-origin POSTs only. The listener also binds exclusively to loopback.
        if not self._host_ok() or self.headers.get("Origin") != f"http://{self.headers.get('Host')}":
            self._reply(403, {"error": "Open the harness from its local Pi server."})
            return
        if self.path not in {BASE + "api/run", BASE + "api/stop"}:
            self._reply(404, {"error": "Unknown harness endpoint."})
            return
        try:
            client = self._client()
            length = int(self.headers.get("Content-Length", 0))
            if not 0 < length <= 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError("Expected a small JSON request.")
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict) or type(body.get("job")) is not int:
                raise ValueError("Missing harness job ID.")
            if self.path.endswith("/run"):
                self.harness.start(client, body["job"], body.get("moves"))
            else:
                self.harness.stop(body["job"])
            self._reply(200, self.harness.status(client))
        except ValueError as error:
            self._reply(400, {"error": str(error)})
        except RuntimeError as error:
            self._reply(409, {"error": str(error)})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hardware", action="store_true", help="enable physical Motor HAT output")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--dist", type=Path, default=Path(__file__).resolve().parent / "dist")
    args = parser.parse_args()
    if not (args.dist / "index.html").is_file():
        parser.error("Build the site first with npm ci and npm run build, or supply --dist.")
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535.")

    mode = "hardware" if args.hardware else "dry-run"
    harness = Harness(MotorDriver() if args.hardware else DryRunDriver(), mode)
    handler = functools.partial(Handler, harness=harness, directory=str(args.dist), port=args.port)
    signal.signal(signal.SIGTERM, lambda *_: signal.raise_signal(signal.SIGINT))
    try:
        with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
            print(f"{mode} harness: http://127.0.0.1:{args.port}{BASE}#harness", flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        harness.close()


if __name__ == "__main__":
    main()
