"""Read and validate the private, synthetic Harv snapshot contract."""

import json
import re
from time import time

import aiohttp

PATH = "/ha/v2/snapshot"
MAX_BYTES = 8192
FRESHNESS_MS = 900_000
CLOCK_SKEW_MS = 15_000
ID = re.compile(r"[a-f0-9]{32}")
SCOPE = re.compile(r"[a-f0-9]{32}_[a-f0-9]{32}")
KEY = re.compile(r"hp-ha\+[a-f0-9]{64}")
FIELDS = {
    "ThermalBattery_percent",
    "TankTemp_fahrenheit",
    "HotWaterTemp_fahrenheit",
    "WaterFlow_active",
    "HeatCall_active",
    "HeatPump_running",
    "HeatPump_watts",
}


class SnapshotError(Exception):
    """Carry only a fixed, safe reason code."""


def binding(frame):
    """Opaque household and device identity, independent of transport."""
    return f"{frame['householdId']}_{frame['deviceId']}"


def validate_frame(frame, expected=None):
    """Reject unmarked, mismatched, stale or unsupported snapshots."""
    if (
        not isinstance(frame, dict)
        or frame.keys()
        != {
            "schemaVersion",
            "synthetic",
            "householdId",
            "deviceId",
            "source",
            "status",
            "observedAtMs",
            "values",
        }
        or type(frame["schemaVersion"]) is not int
        or frame["schemaVersion"] != 2
        or frame["synthetic"] is not True
        or not all(
            isinstance(frame[name], str) and ID.fullmatch(frame[name])
            for name in ("householdId", "deviceId")
        )
        or frame["source"] not in ("native", "logger-db")
        or frame["status"] not in ("fresh", "stale", "dead", "unavailable")
        or not isinstance(frame["values"], dict)
        or frame["values"].keys() != FIELDS
    ):
        raise SnapshotError("invalid_snapshot")
    if expected is not None and binding(frame) != expected:
        raise SnapshotError("scope_mismatch")
    observed = frame["observedAtMs"]
    if (
        frame["status"] != "fresh"
        or type(observed) is not int
        or not 0 < observed <= 8_640_000_000_000_000
        or not -CLOCK_SKEW_MS <= time() * 1000 - observed <= FRESHNESS_MS
    ):
        raise SnapshotError("snapshot_unavailable")
    return frame


def unique_object(pairs):
    """Reject ambiguous JSON fields, including identity and version."""
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate JSON field")
    return result


async def read_snapshot(port, key, expected=None):
    """Loopback-only GET with a dedicated credential and bounded response."""
    if type(port) is not int or not 1024 <= port <= 65535:
        raise SnapshotError("invalid_config")
    if not isinstance(key, str) or not KEY.fullmatch(key):
        raise SnapshotError("invalid_config")
    try:
        # A private session avoids shared cookies and environment proxy use.
        async with (
            aiohttp.ClientSession(
                timeout=aiohttp.ClientTimeout(total=5),
                cookie_jar=aiohttp.DummyCookieJar(),
                trust_env=False,
                auto_decompress=False,
            ) as session,
            session.get(
                f"http://127.0.0.1:{port}{PATH}",
                headers={
                    "Authorization": f"Bearer {key}",
                    "Accept": "application/json",
                    "Accept-Encoding": "identity",
                },
                allow_redirects=False,
            ) as response,
        ):
            if response.status in (401, 403):
                raise SnapshotError("auth_denied")
            if response.status != 200:
                raise SnapshotError("cache_unavailable")
            if response.content_type != "application/json":
                raise SnapshotError("invalid_snapshot")
            raw = bytearray()
            async for chunk in response.content.iter_chunked(4096):
                raw.extend(chunk)
                if len(raw) > MAX_BYTES:
                    raise SnapshotError("invalid_snapshot")
            frame = json.loads(raw, object_pairs_hook=unique_object)
    except (aiohttp.ClientError, TimeoutError):
        raise SnapshotError("cache_unavailable") from None
    except (ValueError, RecursionError):
        raise SnapshotError("invalid_snapshot") from None
    return validate_frame(frame, expected)
