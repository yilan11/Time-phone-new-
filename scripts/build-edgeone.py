#!/usr/bin/env python3
"""Offline, deterministic candidate builder. No network, upload or credential access."""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

MANIFEST = "scripts/edgeone-runtime-files.txt"
MAX_FILE = 64 * 1024 * 1024
MAX_TOTAL = 128 * 1024 * 1024
SHA = re.compile(r"[0-9a-f]{40}\Z")
DIGEST = re.compile(r"[0-9a-f]{64}\Z")
REQUIRED = {"index.html", "edgeone.json", "cloud-functions/api/reply-job.js",
            "cloud-functions/_lib/reply-job-core.js", "cloud-functions/package.json"}
OVERLAY = {"middleware.js", "edgeone.json"}
BLOB_SDK = "cloud-functions/node_modules/@edgeone/pages-blob/"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args], stderr=subprocess.DEVNULL)


def safe_path(path):
    parts = path.split("/")
    return (bool(path) and not path.startswith("/") and "\\" not in path
            and not any(p in ("", ".", "..") for p in parts)
            and not any(any(ord(c) < 32 for c in p) for p in parts)
            and not any(p.lower().startswith((".env", "test-only")) for p in parts))


def excluded(path):
    return path in {".gitignore", "AGENTS.md", "README.md", "snowfall-assets/.gitkeep"} or path.startswith(
        (".github/", "docs/", "tests/", "scripts/", "app-templates/", "mcp-proxy/"))


def load_source(repo, commit):
    require(SHA.fullmatch(commit), "source must be a full lowercase commit SHA")
    require(git(repo, "rev-parse", commit + "^{commit}").decode().strip() == commit, "source SHA mismatch")
    entries = {}
    for record in git(repo, "ls-tree", "-r", "-z", commit).split(b"\0"):
        if not record:
            continue
        meta, path = record.split(b"\t", 1)
        mode, typ, blob = meta.decode().split()
        path = path.decode()
        require(safe_path(path), "unsafe source path")
        require(typ == "blob" and mode in ("100644", "100755"), "non-regular tracked entry")
        entries[path] = blob
    require(MANIFEST in entries, "missing reviewed runtime inventory at source SHA")
    allow = git(repo, "cat-file", "blob", entries[MANIFEST]).decode().splitlines()
    require(len(allow) == len(set(allow)) and all(safe_path(p) and not excluded(p) for p in allow),
            "invalid runtime inventory")
    require(REQUIRED <= set(allow) and "middleware.js" not in allow, "missing required files or unexpected gate")
    require(set(allow) == {p for p in entries if not excluded(p)}, "runtime inventory differs from source tree")
    out = {}
    total = 0
    for path in sorted(allow):
        size = int(git(repo, "cat-file", "-s", entries[path]))
        total += size
        require(0 < size <= MAX_FILE and total <= MAX_TOTAL, "source file empty or package size limit")
        out[path] = git(repo, "cat-file", "blob", entries[path])
    return out


def read_approved_overlay(path, expected, retain_blob_sdk=False):
    require(DIGEST.fullmatch(expected), "approved ZIP SHA256 required")
    # Hash the exact bytes that will be read, rather than reopening a mutable path.
    require(path.stat().st_size <= MAX_TOTAL, "approved ZIP too large")
    raw = path.read_bytes()
    require(len(raw) <= MAX_TOTAL and digest(raw) == expected, "approved ZIP hash mismatch")
    import io
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        names = z.namelist()
        require(len(names) == len(set(names)), "duplicate approved ZIP entries")
        require(OVERLAY <= set(names), "approved ZIP lacks gate/config")
        out = {}
        old_files = {info.filename for info in z.infolist() if not info.is_dir()}
        require(all(safe_path(name) for name in old_files), "unsafe approved ZIP path")
        retained = {name for name in old_files if name.startswith(BLOB_SDK)} if retain_blob_sdk else set()
        if retain_blob_sdk:
            require(BLOB_SDK + "package.json" in retained and len(retained) > 1,
                    "approved Blob SDK package missing or incomplete")
        total = 0
        for name in sorted(OVERLAY | retained):
            info = z.getinfo(name)
            kind = (info.external_attr >> 16) & 0o170000
            require(kind in (0, 0o100000) and not info.is_dir() and 0 < info.file_size <= MAX_FILE,
                    "invalid approved overlay file")
            total += info.file_size
            require(total <= MAX_TOTAL, "approved overlay size limit")
            out[name] = z.read(info)
        return out, old_files, retained


def merged_config(source, approved):
    def object_json(raw):
        def unique(items):
            out = {}
            for key, value in items:
                require(key not in out, "duplicate configuration key")
                out[key] = value
            return out
        value = json.loads(raw, object_pairs_hook=unique,
                           parse_constant=lambda _: (_ for _ in ()).throw(ValueError("invalid JSON constant")))
        require(type(value) is dict, "configuration must be object")
        return value

    def merge(a, b):
        for key, value in b.items():
            if key not in a:
                a[key] = value
            elif type(a[key]) is dict and type(value) is dict:
                merge(a[key], value)
            else:
                require(type(a[key]) is type(value) and a[key] == value, "conflicting source/approved config")
        return a

    src, old = object_json(source), object_json(approved)
    require(src.get("cloudFunctions", {}).get("maxDuration") == 120, "source cloud duration mismatch")
    # The approved EdgeOne package must include the routing protection, not just cloud duration.
    require(any(k != "cloudFunctions" for k in old), "approved routing config missing")
    result = merge(old, src)
    require(result["cloudFunctions"]["maxDuration"] == 120, "merged cloud duration mismatch")
    return (json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False) + "\n").encode()


def build(repo, commit, approved_zip, approved_hash, output, approved_removals=(), retain_blob_sdk=False):
    require(output.suffix == ".zip", "output must be a ZIP")
    report_path = output.with_suffix(".manifest.json")
    require(not output.exists() and not report_path.exists(), "refuse to overwrite existing artifact")
    require(output.parent.is_dir(), "output directory missing")
    files = load_source(repo, commit)
    overlay, old_files, retained = read_approved_overlay(approved_zip, approved_hash, retain_blob_sdk)
    require(not retained.intersection(files), "retained SDK conflicts with source")
    if retained:
        source_package = json.loads(files["cloud-functions/package.json"])
        sdk_package = json.loads(overlay[BLOB_SDK + "package.json"])
        pinned = source_package.get("dependencies", {}).get("@edgeone/pages-blob")
        require(isinstance(pinned, str) and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", pinned)
                and sdk_package.get("name") == "@edgeone/pages-blob"
                and sdk_package.get("version") == pinned, "approved Blob SDK version/name mismatch")
    # Exact reviewed removals remain required for every other old runtime path.
    old_only = {p for p in old_files - set(files) - OVERLAY - retained if not excluded(p)}
    require(set(approved_removals) == old_only and len(approved_removals) == len(old_only),
            "unreviewed previous-package-only paths; compare private inventories first")
    files["middleware.js"] = overlay["middleware.js"]
    files["edgeone.json"] = merged_config(files["edgeone.json"], overlay["edgeone.json"])
    files.update({name: overlay[name] for name in retained})
    require(sum(map(len, files.values())) <= MAX_TOTAL, "combined package size limit")
    # Fixed ordering, timestamps, modes and uncompressed ZIP records.
    # The private manifest is separate, never served as a site asset.
    with tempfile.TemporaryDirectory(dir=output.parent) as work:
        tmp = Path(work) / "candidate.zip"
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_STORED) as z:
            for name, data in sorted(files.items()):
                info = zipfile.ZipInfo(name, (1980, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, data)
        with zipfile.ZipFile(tmp) as z:
            require(z.testzip() is None and set(z.namelist()) == set(files), "ZIP verification failed")
            for name, data in files.items():
                require(z.read(name) == data, "ZIP content mismatch")
        result = {"source_commit": commit, "approved_overlay_zip_sha256": approved_hash,
                  "zip_sha256": digest(tmp.read_bytes()), "file_count": len(files),
                  "format": "snowfall-edgeone-zip-v1",
                  "previous_package_only_paths": sorted(old_files - set(files)),
                  "reviewed_runtime_removals": sorted(old_only),
                  "retained_approved_blob_sdk_paths": sorted(retained),
                  "files": [{"path": name, "bytes": len(data), "sha256": digest(data),
                             "origin": "approved-overlay" if name == "middleware.js" else
                             "merged-config" if name == "edgeone.json" else
                             "approved-blob-sdk" if name in retained else "source"}
                            for name, data in sorted(files.items())]}
        # Exclusive creation protects existing files. Clean up if output/report creation fails.
        created = []
        try:
            with output.open("xb") as f:
                created.append(output)
                f.write(tmp.read_bytes())
            with report_path.open("x", encoding="utf-8", newline="\n") as f:
                created.append(report_path)
                json.dump(result, f, indent=2, ensure_ascii=False, sort_keys=True)
                f.write("\n")
        except Exception:
            for path in created:
                path.unlink(missing_ok=True)
            raise
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path("."))
    parser.add_argument("--commit", required=True)
    parser.add_argument("--approved-zip", type=Path, required=True)
    parser.add_argument("--approved-sha256", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--approved-removed-path", action="append", default=[],
                        help="exact previously deployed runtime-only path explicitly reviewed for removal")
    parser.add_argument("--retain-approved-blob-sdk", action="store_true",
                        help="retain the complete reviewed cloud-functions Blob SDK from the hash-verified ZIP")
    args = parser.parse_args()
    try:
        result = build(args.repo, args.commit, args.approved_zip, args.approved_sha256, args.output,
                       args.approved_removed_path, args.retain_approved_blob_sdk)
    except (ValueError, OSError, subprocess.SubprocessError, zipfile.BadZipFile, TypeError, AttributeError) as exc:
        # Do not echo raw source, env, JSON content or subprocess command output.
        print("Build refused: " + (str(exc) if type(exc) is ValueError and not isinstance(exc, json.JSONDecodeError)
                                   else type(exc).__name__), file=sys.stderr)
        return 1
    print(json.dumps({k: result[k] for k in ("source_commit", "zip_sha256", "file_count")}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
