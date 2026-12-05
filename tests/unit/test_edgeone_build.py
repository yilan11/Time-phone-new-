import importlib.util
import json
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/build-edgeone.py"
spec = importlib.util.spec_from_file_location("builder", SCRIPT)
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.git("init", "-q")
        for path in b.REQUIRED:
            p = self.repo / path
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text('{"cloudFunctions":{"maxDuration":120}}' if path == "edgeone.json" else "fixture")
        p = self.repo / b.MANIFEST
        p.parent.mkdir()
        p.write_text("\n".join(sorted(b.REQUIRED)) + "\n")
        self.commit = self.save()
        self.approved = self.root / "approved.zip"
        self.write_overlay()

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.repo), *args]).decode().strip()

    def save(self):
        self.git("add", "-A")
        self.git("-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture")
        return self.git("rev-parse", "HEAD")

    def write_overlay(self, gate=True, config=None):
        with zipfile.ZipFile(self.approved, "w") as z:
            if gate:
                z.writestr("middleware.js", "// synthetic fixture only")
            z.writestr("edgeone.json", json.dumps(config if config is not None else
                        {"redirects": [{"fixture": True}], "cloudFunctions": {"maxDuration": 120}}))
            z.writestr("tests/old-fixture.js", "must not copy")
        self.hash = b.digest(self.approved.read_bytes())

    def build(self, name="out.zip", **kw):
        return b.build(self.repo, kw.get("commit", self.commit), self.approved, kw.get("hash", self.hash),
                       self.root / name, kw.get("removed", ()))

    def test_reproducible_and_exact_overlay(self):
        first, second = self.build(), self.build("other.zip")
        self.assertEqual(first, second)
        self.assertEqual((self.root / "out.zip").read_bytes(), (self.root / "other.zip").read_bytes())
        with zipfile.ZipFile(self.root / "out.zip") as z:
            self.assertEqual(set(z.namelist()), b.REQUIRED | {"middleware.js"})
            self.assertEqual(z.read("middleware.js"), b"// synthetic fixture only")
            self.assertEqual(json.loads(z.read("edgeone.json"))["cloudFunctions"]["maxDuration"], 120)
            self.assertEqual(json.loads(z.read("edgeone.json"))["redirects"], [{"fixture": True}])
        self.assertEqual(json.loads((self.root / "out.manifest.json").read_text()), first)

    def test_hash_and_missing_gate_fail_closed(self):
        with self.assertRaises(ValueError):
            self.build(hash="0" * 64)
        self.write_overlay(gate=False)
        with self.assertRaises(ValueError):
            self.build()
        self.assertFalse((self.root / "out.zip").exists())

    def test_missing_routing_and_conflict_refused(self):
        for config in ({"cloudFunctions": {"maxDuration": 120}},
                       {"redirects": [], "cloudFunctions": {"maxDuration": 30}}):
            self.write_overlay(config=config)
            with self.assertRaises(ValueError):
                self.build()
        self.assertFalse((self.root / "out.zip").exists())

    def test_unreviewed_new_file_and_worktree_edits(self):
        (self.repo / "index.html").write_text("uncommitted")
        self.build()
        with zipfile.ZipFile(self.root / "out.zip") as z:
            self.assertEqual(z.read("index.html"), b"fixture")
        (self.repo / "extra.js").write_text("new")
        with self.assertRaises(ValueError):
            self.build("new.zip", commit=self.save())

    def test_no_overwrite_or_floating_ref(self):
        with self.assertRaises(ValueError):
            self.build(commit="HEAD")
        self.build()
        before = (self.root / "out.zip").read_bytes()
        with self.assertRaises(ValueError):
            self.build()
        self.assertEqual((self.root / "out.zip").read_bytes(), before)

    def test_previous_runtime_only_paths_require_exact_review(self):
        with zipfile.ZipFile(self.approved, "a") as z:
            z.writestr("previous-extra.js", "previous runtime")
        self.hash = b.digest(self.approved.read_bytes())
        for removed in ((), ("incorrect.js",), ("previous-extra.js", "incorrect.js")):
            with self.assertRaises(ValueError):
                self.build(removed=removed)
        result = self.build(removed=("previous-extra.js",))
        self.assertEqual(result["reviewed_runtime_removals"], ["previous-extra.js"])
        self.assertEqual(result["previous_package_only_paths"], ["previous-extra.js", "tests/old-fixture.js"])

    def test_duplicate_overlay_entries_refused(self):
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            with zipfile.ZipFile(self.approved, "a") as z:
                z.writestr("middleware.js", "second")
        with self.assertRaises(ValueError):
            self.build(hash=b.digest(self.approved.read_bytes()))


if __name__ == "__main__":
    unittest.main()
