#!/usr/bin/env python3
"""STAR 01 — CINEMAX source intelligence, monitoring and repair.

Read-only by default. `repair` is gated off and only proposes a patch.

Commands:
    scan    probe every registered playback source
    report  aggregate local history (no network)
    repair  propose a verified replacement (disabled until activation gate)

Stdlib only so it runs on a bare Termux install.
"""

from __future__ import annotations

import argparse
import concurrent.futures as futures
import hashlib
import json
import os
import random
import re
import sqlite3
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

TOOL_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOL_DIR.parent.parent
DEFAULT_REGISTRY = REPO_ROOT / "public" / "data" / "streaming" / "sources.json"
DATA_DIR = TOOL_DIR / "data"
DB_PATH = DATA_DIR / "audit.db"
SCANS_DIR = DATA_DIR / "scans"
CONFIG_PATH = TOOL_DIR / "config.json"

UA = "STAR01/0.1 (CINEMAX source monitor; contact via repository issues)"
STATUSES = ("WORKING", "BROKEN", "EXPIRED", "WRONG_CONTENT", "EMBED_ONLY", "UNVERIFIED", "NO_SOURCE")

DEFAULTS = {
    "registry": str(DEFAULT_REGISTRY),
    "max_concurrency": 2,
    "per_host_interval_seconds": 1.0,
    "timeout_seconds": 20,
    "probe_bytes": 2048,
    "retries": 2,
    "park_after_429": 2,
    "activation": {"playback_pilot_passed": False},
}


# ---------------------------------------------------------------- utilities

def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def scan_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return f"scan-{stamp}-{os.urandom(3).hex()}"


def load_config() -> dict:
    cfg = dict(DEFAULTS)
    if CONFIG_PATH.exists():
        try:
            cfg.update(json.loads(CONFIG_PATH.read_text()))
        except json.JSONDecodeError as exc:
            raise SystemExit(f"config error: {exc}")
    return cfg


def load_registry(path: Path) -> tuple[list[dict], dict]:
    raw = path.read_bytes()
    sources = json.loads(raw)
    meta = {
        "path": str(path),
        "count": len(sources),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "generatedAt": None,
    }
    return sources, meta


class HostGate:
    """Spacing + parking per host. Prevents hammering a provider."""

    def __init__(self, interval: float, park_after: int):
        self.interval = max(interval, 0.0)
        self.park_after = park_after
        self._lock = threading.Lock()
        self._next: dict[str, float] = {}
        self._strikes: dict[str, int] = {}
        self._parked: dict[str, str] = {}

    @staticmethod
    def host(url: str) -> str:
        m = re.match(r"^https?://([^/]+)", url)
        return (m.group(1) if m else url).lower()

    def acquire(self, url: str) -> None:
        host = self.host(url)
        while True:
            with self._lock:
                if host in self._parked:
                    raise ParkedHost(self._parked[host])
                wait = self._next.get(host, 0.0) - time.monotonic()
                if wait <= 0:
                    self._next[host] = time.monotonic() + self.interval
                    return
            time.sleep(min(wait, 0.5) + random.uniform(0, 0.05))

    def strike(self, url: str) -> bool:
        host = self.host(url)
        with self._lock:
            self._strikes[host] = self._strikes.get(host, 0) + 1
            if self._strikes[host] >= self.park_after:
                self._parked[host] = "rate limited (429) during this scan"
                return True
            return False

    def parked(self) -> dict[str, str]:
        with self._lock:
            return dict(self._parked)


class ParkedHost(RuntimeError):
    pass


def sniff_container(head: bytes) -> str:
    if len(head) >= 12 and head[4:8] == b"ftyp":
        return "mp4"
    if head[:4] == b"\x1a\x45\xdf\xa3":
        return "webm" if b"webm" in head[:64] else "matroska"
    if head[:4] == b"RIFF" and head[8:12] == b"AVI ":
        return "unknown"
    return "unknown"


def ffprobe_duration(url: str) -> float | None:
    exe = shutil_which("ffprobe")
    if not exe:
        return None
    try:
        out = subprocess.run(
            [exe, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", "-timeout", "20000000", url],
            capture_output=True, text=True, timeout=45, check=False,
        )
        val = out.stdout.strip()
        return float(val) if val else None
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


def shutil_which(name: str) -> str | None:
    for d in os.environ.get("PATH", "").split(os.pathsep):
        p = Path(d) / name
        if p.is_file() and os.access(p, os.X_OK):
            return str(p)
    return None


# ---------------------------------------------------------------- probing

def probe(source: dict, cfg: dict, gate: HostGate, use_ffprobe: bool) -> dict:
    url = source.get("url", "")
    result = {
        "sourceId": source.get("id", ""),
        "providerId": source.get("providerId", ""),
        "url": url,
        "finalUrl": None,
        "status": "UNVERIFIED",
        "identity": "UNKNOWN",
        "stageReached": 0,
        "httpStatus": None,
        "contentType": None,
        "contentLength": None,
        "rangeSupport": None,
        "container": None,
        "durationSeconds": None,
        "durationDeltaPct": None,
        "declaredQuality": source.get("quality", "unknown"),
        "reason": None,
        "checks": [],
    }

    def check(stage: int, name: str, ok, detail=None, elapsed=None):
        result["checks"].append(
            {"stage": stage, "name": name, "ok": ok, "detail": detail, "elapsedMs": elapsed}
        )
        if ok:
            result["stageReached"] = stage

    if source.get("type") != "native-video" or source.get("embedding") not in (None, "native"):
        result["status"] = "EMBED_ONLY"
        result["stageReached"] = 7
        check(7, "hosting", True, "embed source; playback not verifiable here")
        return result

    if not re.match(r"^https://", url):
        result["status"] = "BROKEN"
        result["reason"] = "not https"
        check(1, "reachability", False, "url is not https")
        return result

    ctx = ssl.create_default_context()
    opener = urllib.request.build_opener(
        urllib.request.HTTPSHandler(context=ctx),
        urllib.request.HTTPRedirectHandler(),
    )
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Range": f"bytes=0-{cfg['probe_bytes'] - 1}",
        "Accept": "video/*,*/*;q=0.5",
    })

    started = time.monotonic()
    resp = None
    for attempt in range(cfg["retries"] + 1):
        try:
            gate.acquire(url)
            resp = opener.open(req, timeout=cfg["timeout_seconds"])
            break
        except urllib.error.HTTPError as exc:
            code = exc.code
            result["httpStatus"] = code
            if code == 429:
                if gate.strike(url):
                    result["status"] = "UNVERIFIED"
                    result["reason"] = "provider rate limited; host parked"
                    check(2, "response", None, "429")
                    return result
            if code in (404, 410):
                result["status"] = "EXPIRED"
                result["reason"] = f"http {code}"
                check(2, "response", False, f"http {code}")
                return result
            if code in (401, 403, 451):
                result["status"] = "UNVERIFIED"
                result["reason"] = f"provider protected (http {code})"
                check(2, "response", None, f"http {code}")
                return result
            if attempt == cfg["retries"]:
                result["status"] = "BROKEN"
                result["reason"] = f"http {code}"
                check(2, "response", False, f"http {code}")
                return result
            time.sleep(2 ** attempt)
        except (urllib.error.URLError, TimeoutError, ssl.SSLError, OSError) as exc:
            if attempt == cfg["retries"]:
                result["status"] = "BROKEN"
                result["reason"] = f"network: {type(exc).__name__}"
                check(1, "reachability", False, str(exc)[:200])
                return result
            time.sleep(2 ** attempt)
    elapsed = int((time.monotonic() - started) * 1000)

    if resp is None:
        result["status"] = "BROKEN"
        result["reason"] = "no response"
        check(1, "reachability", False, "no response")
        return result

    with resp:
        result["httpStatus"] = resp.status
        result["finalUrl"] = resp.geturl()
        ctype = (resp.headers.get("Content-Type") or "").lower()
        result["contentType"] = ctype
        clength = resp.headers.get("Content-Length")
        if clength and clength.isdigit():
            result["contentLength"] = int(clength)
        crange = resp.headers.get("Content-Range")
        head = resp.read(cfg["probe_bytes"]) or b""
        check(1, "reachability", True, f"connected in {elapsed}ms", elapsed)
        check(2, "response", 200 <= resp.status < 300, f"http {resp.status} {ctype}".strip())

        if not (200 <= resp.status < 300) or not head:
            result["status"] = "BROKEN"
            result["reason"] = "non-2xx or empty body"
            return result

        if not ctype.startswith("video/") and not ctype.startswith("application/octet-stream"):
            result["status"] = "BROKEN"
            result["reason"] = f"unexpected content-type {ctype!r}"
            return result

        ranged = resp.status == 206 or bool(crange)
        result["rangeSupport"] = ranged
        check(3, "range", ranged, f"status {resp.status} content-range={crange}")

        container = sniff_container(head)
        result["container"] = container
        check(4, "container", container != "unknown", container)

        declared = source.get("durationSeconds")
        measured = None
        if use_ffprobe:
            measured = ffprobe_duration(result["finalUrl"] or url)
        result["durationSeconds"] = measured if measured is not None else declared
        if measured and declared:
            delta = abs(measured - float(declared)) / float(declared) * 100.0
            result["durationDeltaPct"] = round(delta, 2)
            if delta > 10:
                result["status"] = "WRONG_CONTENT"
                result["reason"] = f"duration {measured:.1f}s vs registry {declared:.1f}s"
                check(5, "duration", False, result["reason"])
                return result
            check(5, "duration", True, f"delta {delta:.1f}%")
        else:
            check(5, "duration", None, "unmeasured (ffprobe absent or refused)")

        # A bare MP4 cannot prove which film it is. Never upgrade to VERIFIED.
        result["identity"] = "VERIFIED_WITH_SECONDARY_SOURCE"
        check(6, "identity", None, "registry provenance only; frame identity unprovable for native file")

        if not ranged or container == "unknown":
            result["status"] = "BROKEN"
            result["reason"] = "media does not stream (no range or unreadable container)"
            return result

        result["status"] = "WORKING"
        check(7, "hosting", True, "native-video")
    return result


# ---------------------------------------------------------------- storage

def init_db() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    SCANS_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS scans (
            scan_id TEXT PRIMARY KEY,
            started_at TEXT NOT NULL,
            finished_at TEXT,
            total INTEGER, working INTEGER, broken INTEGER, expired INTEGER,
            wrong_content INTEGER, embed_only INTEGER, unverified INTEGER,
            no_source INTEGER, registry_sha256 TEXT, mode TEXT
        );
        CREATE TABLE IF NOT EXISTS checks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scan_id TEXT NOT NULL,
            source_id TEXT NOT NULL,
            provider_id TEXT,
            url TEXT NOT NULL,
            final_url TEXT,
            status TEXT NOT NULL,
            identity TEXT,
            stage_reached INTEGER,
            http_status INTEGER,
            reason TEXT,
            elapsed_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_checks_source ON checks(source_id, id);
        CREATE INDEX IF NOT EXISTS idx_checks_scan ON checks(scan_id);
        CREATE TABLE IF NOT EXISTS repairs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_id TEXT NOT NULL,
            old_url TEXT NOT NULL,
            candidate_url TEXT,
            verdict TEXT NOT NULL,
            evidence TEXT,
            created_at TEXT NOT NULL
        );
        """
    )
    return conn


def summarise(results: list[dict]) -> dict:
    s = {
        "total": len(results),
        "working": 0, "broken": 0, "expired": 0, "wrongContent": 0,
        "embedOnly": 0, "unverified": 0, "noSource": 0,
    }
    key = {
        "WORKING": "working", "BROKEN": "broken", "EXPIRED": "expired",
        "WRONG_CONTENT": "wrongContent", "EMBED_ONLY": "embedOnly",
        "UNVERIFIED": "unverified", "NO_SOURCE": "noSource",
    }
    for r in results:
        s[key.get(r["status"], "unverified")] += 1
    return s


def provider_stats(results: list[dict], parked: dict[str, str]) -> list[dict]:
    out: dict[str, dict] = {}
    for r in results:
        pid = r.get("providerId") or "unknown"
        row = out.setdefault(pid, {"providerId": pid, "total": 0, "working": 0,
                                   "parked": False, "parkReason": None})
        row["total"] += 1
        if r["status"] == "WORKING":
            row["working"] += 1
    for pid, reason in parked.items():
        for row in out.values():
            if reason and row["providerId"] == pid:
                row["parked"] = True
                row["parkReason"] = reason
    for pid, reason in parked.items():
        if not any(row["providerId"] == pid for row in out.values()):
            out[pid] = {"providerId": pid, "total": 0, "working": 0,
                        "parked": True, "parkReason": reason}
    return sorted(out.values(), key=lambda r: r["providerId"])


# ---------------------------------------------------------------- commands

def cmd_scan(args, cfg) -> int:
    registry_path = Path(args.registry or cfg["registry"]).resolve()
    if not registry_path.exists():
        print(f"registry not found: {registry_path}", file=sys.stderr)
        return 2
    sources, meta = load_registry(registry_path)
    if args.provider:
        sources = [s for s in sources if s.get("providerId") == args.provider]
    if args.limit:
        sources = sources[: args.limit]
    if not sources:
        print("no sources matched", file=sys.stderr)
        return 2

    sid = scan_id()
    started = now_iso()
    gate = HostGate(cfg["per_host_interval_seconds"], cfg["park_after_429"])
    use_ffprobe = bool(args.ffprobe)
    results: list[dict] = []
    errors: list[str] = []

    print(f"[star01] scan {sid}  sources={len(sources)}  registry={registry_path.name}")

    with futures.ThreadPoolExecutor(max_workers=cfg["max_concurrency"]) as pool:
        futs = {pool.submit(probe, s, cfg, gate, use_ffprobe): s for s in sources}
        for fut in futures.as_completed(futs):
            src = futs[fut]
            try:
                r = fut.result()
            except ParkedHost as exc:
                r = {
                    "sourceId": src.get("id", ""), "providerId": src.get("providerId", ""),
                    "url": src.get("url", ""), "finalUrl": None, "status": "UNVERIFIED",
                    "identity": "UNKNOWN", "stageReached": 0, "httpStatus": None,
                    "contentType": None, "contentLength": None, "rangeSupport": None,
                    "container": None, "durationSeconds": None, "durationDeltaPct": None,
                    "declaredQuality": src.get("quality", "unknown"),
                    "reason": str(exc), "checks": [],
                }
            except Exception as exc:  # noqa: BLE001 - a single source must not kill the scan
                errors.append(f"{src.get('id')}: {type(exc).__name__}: {exc}")
                r = {
                    "sourceId": src.get("id", ""), "providerId": src.get("providerId", ""),
                    "url": src.get("url", ""), "finalUrl": None, "status": "UNVERIFIED",
                    "identity": "UNKNOWN", "stageReached": 0, "httpStatus": None,
                    "contentType": None, "contentLength": None, "rangeSupport": None,
                    "container": None, "durationSeconds": None, "durationDeltaPct": None,
                    "declaredQuality": src.get("quality", "unknown"),
                    "reason": "probe crashed", "checks": [],
                }
            results.append(r)
            print(f"  {r['status']:<13} {r['sourceId']:<32} {r['reason'] or ''}")

    summary = summarise(results)
    doc = {
        "schemaVersion": 1,
        "scanId": sid,
        "startedAt": started,
        "finishedAt": now_iso(),
        "dryRun": True,
        "registry": meta,
        "summary": summary,
        "results": sorted(results, key=lambda r: r["sourceId"]),
        "providers": provider_stats(results, gate.parked()),
        "errors": errors,
    }

    SCANS_DIR.mkdir(parents=True, exist_ok=True)
    out = SCANS_DIR / f"{sid}.json"
    out.write_text(json.dumps(doc, indent=2) + "\n")

    initialise = init_db()
    initialise.execute(
        "INSERT INTO scans (scan_id, started_at, finished_at, total, working, broken, expired,"
        " wrong_content, embed_only, unverified, no_source, registry_sha256, mode)"
        " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
        (sid, doc["startedAt"], doc["finishedAt"], summary["total"], summary["working"],
         summary["broken"], summary["expired"], summary["wrongContent"], summary["embedOnly"],
         summary["unverified"], summary["noSource"], meta["sha256"], "scan"),
    )
    initialise.executemany(
        "INSERT INTO checks (scan_id, source_id, provider_id, url, final_url, status, identity,"
        " stage_reached, http_status, reason, elapsed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [(sid, r["sourceId"], r["providerId"], r["url"], r["finalUrl"], r["status"],
          r["identity"], r["stageReached"], r["httpStatus"], r["reason"], now_iso())
         for r in results],
    )
    initialise.commit()
    initialise.close()

    print(f"\n[star01] {summary['working']}/{summary['total']} working"
          f" · broken={summary['broken']} expired={summary['expired']}"
          f" wrong={summary['wrongContent']} unverified={summary['unverified']}")
    print(f"[star01] wrote {out.relative_to(REPO_ROOT)}")

    if args.emit_report:
        md_path = REPO_ROOT / "reports" / "star01-scan-latest.md"
        md_path.write_text(render_markdown(doc))
        print(f"[star01] wrote {md_path.relative_to(REPO_ROOT)}")

    broken = summary["broken"] + summary["expired"] + summary["wrongContent"]
    return 1 if broken else 0


def render_markdown(doc: dict) -> str:
    s = doc["summary"]
    lines = [
        "# STAR 01 — latest scan",
        "",
        f"- scan: `{doc['scanId']}`",
        f"- started: {doc['startedAt']}",
        f"- finished: {doc['finishedAt']}",
        f"- registry: `{doc['registry']['path']}` ({doc['registry']['count']} sources, sha256 `{doc['registry']['sha256'][:12]}…`)",
        "",
        "| status | count |",
        "|---|---|",
        f"| working | {s['working']} |",
        f"| broken | {s['broken']} |",
        f"| expired | {s['expired']} |",
        f"| wrong content | {s['wrongContent']} |",
        f"| embed only | {s['embedOnly']} |",
        f"| unverified | {s['unverified']} |",
        "",
        "## Per source",
        "",
        "| source | provider | status | stage | http | reason |",
        "|---|---|---|---|---|---|",
    ]
    for r in doc["results"]:
        lines.append(
            f"| `{r['sourceId']}` | {r['providerId']} | {r['status']} | "
            f"{r['stageReached']} | {r['httpStatus']} | {r['reason'] or ''} |"
        )
    if doc.get("providers"):
        lines += ["", "## Providers", "", "| provider | total | working | parked |", "|---|---|---|---|"]
        for p in doc["providers"]:
            lines.append(f"| {p['providerId']} | {p['total']} | {p['working']} | {p['parkReason'] or 'no'} |")
    lines += ["", "Identity note: a source marked WORKING is a readable, ranged, video "
              "asset. Its *identity* is VERIFIED_WITH_SECONDARY_SOURCE — the file is "
              "not frame-verified against the title.", ""]
    return "\n".join(lines)


def cmd_report(args, cfg) -> int:
    if not DB_PATH.exists():
        print("no audit history yet; run `star01.py scan` first", file=sys.stderr)
        return 2
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    scans = [dict(r) for r in conn.execute(
        "SELECT * FROM scans ORDER BY started_at DESC LIMIT ?", (args.limit,)
    )]
    if not scans:
        print("no scans recorded", file=sys.stderr)
        return 2
    latest = scans[0]
    rows = [dict(r) for r in conn.execute(
        "SELECT * FROM checks WHERE scan_id = ? ORDER BY source_id", (latest["scan_id"],)
    )]
    previous = scans[1] if len(scans) > 1 else None
    changes = []
    if previous:
        prev = {r["source_id"]: r["status"] for r in conn.execute(
            "SELECT source_id, status FROM checks WHERE scan_id = ?", (previous["scan_id"],)
        )}
        for r in rows:
            old = prev.get(r["source_id"])
            if old and old != r["status"]:
                changes.append({"sourceId": r["source_id"], "from": old, "to": r["status"]})
    conn.close()

    doc = {
        "schemaVersion": 1,
        "generatedAt": now_iso(),
        "latestScan": latest,
        "previousScan": previous,
        "changesSincePrevious": changes,
        "sources": rows,
        "scanHistory": scans,
    }
    if args.format == "json":
        print(json.dumps(doc, indent=2))
    else:
        print(f"# STAR 01 report\n")
        print(f"- latest scan: `{latest['scan_id']}` ({latest['finished_at']})")
        print(f"- working: {latest['working']}/{latest['total']}")
        print(f"- broken: {latest['broken']} · expired: {latest['expired']} · "
              f"wrong: {latest['wrong_content']} · unverified: {latest['unverified']}")
        print(f"- scans in history: {len(scans)}")
        if changes:
            print("\n## Changes since previous scan\n")
            for c in changes:
                print(f"- `{c['sourceId']}`: {c['from']} -> {c['to']}")
        else:
            print("\nNo status changes since the previous scan.")
    return 0


def cmd_repair(args, cfg) -> int:
    gate_open = bool(cfg.get("activation", {}).get("playback_pilot_passed"))
    if not (gate_open and args.i_have_approval):
        print(
            "refused: the activation gate is closed.\n"
            "STAR 01 will not propose or apply a production source change until the\n"
            "CINEMAX playback pilot has produced real playback evidence and the owner\n"
            "has approved activation.\n"
            "See reports/star01-operations.md.",
            file=sys.stderr,
        )
        return 3
    print("gate open, but no candidate source was supplied; nothing to do.", file=sys.stderr)
    return 2


# ---------------------------------------------------------------- entry

def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(prog="star01", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    p_scan = sub.add_parser("scan", help="probe every registered source (read-only)")
    p_scan.add_argument("--registry", help="path to sources.json")
    p_scan.add_argument("--provider", help="only this providerId")
    p_scan.add_argument("--limit", type=int, help="probe at most N sources")
    p_scan.add_argument("--ffprobe", action="store_true", help="measure duration with ffprobe")
    p_scan.add_argument("--emit-report", action="store_true", help="write reports/star01-scan-latest.md")
    p_scan.set_defaults(func=cmd_scan)

    p_rep = sub.add_parser("report", help="aggregate local history (no network)")
    p_rep.add_argument("--format", choices=["json", "md"], default="md")
    p_rep.add_argument("--limit", type=int, default=10)
    p_rep.set_defaults(func=cmd_report)

    p_fix = sub.add_parser("repair", help="propose a replacement (gated off)")
    p_fix.add_argument("--source-id")
    p_fix.add_argument("--i-have-approval", action="store_true")
    p_fix.set_defaults(func=cmd_repair)

    args = parser.parse_args(argv)
    cfg = load_config()
    try:
        return args.func(args, cfg)
    except KeyboardInterrupt:
        print("\ninterrupted; nothing was written to the registry", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
