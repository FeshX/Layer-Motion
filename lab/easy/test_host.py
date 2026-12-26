"""Integration tests with isolated plugin settings and no native dependencies."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

import run
import language


class HostTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.home = self.root/"本地 plugin"
        self.home.mkdir()
        self.entry = self.home/"entry.py"
        self.entry.write_text("""import json, os, sys
from pathlib import Path
Path(__file__).with_suffix(".started").touch()
print(json.dumps(dict(argv=sys.argv[1:],key=os.environ["LAYER_MOTION_PLUGIN"])))
sys.exit(3)
""",encoding="utf8")
        self.spec = self.home/"plugin.json"
        self.data = dict(api=1,id="local",name="Example",actions=["plan"],entry="entry.py")
        run.save(self.spec,self.data)
        self.config = self.root/"config.json"
        run.save(self.config,dict(default="local",manifests=[str(self.spec)]))

    def cli(self,*args):
        return subprocess.run([sys.executable,run.HERE/"run.py",*args],capture_output=True,
            env=dict(os.environ,LAYER_MOTION_PLUGINS=str(self.config),PYTHONIOENCODING="utf-8"),
            encoding="utf8",cwd=self.root,timeout=30)

    def test_language_preference_and_cli_override(self):
        path=self.root/"language.local.json"
        with mock.patch.object(language,"CONFIG",path), mock.patch.object(language,"choice","system"), \
             mock.patch.object(language,"code","zh"),mock.patch.dict(os.environ,{},clear=True):
            language.select("en")
            self.assertEqual(language.initial(),"en")
            self.assertEqual(language.tr("3D 浮雕"),"3D Relief")
            os.environ["SEE_THROUGH_LANG"]="zh"
            self.assertEqual(language.initial(),"zh")
            self.assertEqual(run.read(path)["language"],"en")
            with self.assertRaises(ValueError):
                language.select("bad")

    def test_system_language_and_corrupt_preferences(self):
        path=self.root/"config.local.json"
        path.write_text("broken")
        with mock.patch.object(language,"CONFIG",path), mock.patch.dict(os.environ,{},clear=True), \
             mock.patch.object(language,"system_language",return_value="en"):
            self.assertEqual(language.resolve(language.initial()),"en")

    def test_discovery_is_data_only(self):
        result = self.cli("plugins")
        self.assertEqual(result.returncode,0,result.stderr)
        info = json.loads(result.stdout)
        self.assertEqual([p["id"] for p in info["plugins"]],["easy","sheets","relief","local"])
        self.assertEqual(info["default"],"local")
        self.assertFalse(self.entry.with_suffix(".started").exists())

    def test_preserve_argv_stdout_and_pending_exit(self):
        args = ["plan","job space & 中文","--option","%PATH%"]
        result = self.cli(*args)
        self.assertEqual(result.returncode,3,result.stderr)
        self.assertEqual(json.loads(result.stdout),dict(argv=args,key="local"))
        self.assertTrue(self.entry.with_suffix(".started").exists())

    def test_invalid_command_never_runs(self):
        for args in (["--plugin","missing","plan"],["pack","any"],["--plugin","local","_matte"]):
            self.assertNotEqual(self.cli(*args).returncode,0)
        self.assertFalse(self.entry.with_suffix(".started").exists())

    def test_only_relative_in_plugin_entry_accepted(self):
        (self.root/"outside.py").touch()
        for patch in (dict(entry="../outside.py"),dict(entry=str(self.entry)),dict(api=2),
                      dict(id="easy"),dict(id="EASY"),dict(actions=["help"]),dict(id="../a"),dict(actions=["plan","plan"]),dict(input="url")):
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                run.save(self.spec,{**self.data,**patch})
                run.discover(self.config)

    def test_no_job_plugin_autoload(self):
        run.save(self.config,{})
        run.save(self.root/"plugin.json",self.data)
        info = json.loads(self.cli("plugins").stdout)
        self.assertEqual(info["default"],"easy")
        self.assertEqual(len(info["plugins"]),3)

    def test_sheets_is_offline_escapes_filenames_and_ignores_subfolders(self):
        (self.home/"a & b.PNG").touch()
        (self.home/"file.html").touch()
        (self.home/"sub").mkdir()
        (self.home/"sub"/"hidden.jpg").touch()
        with mock.patch.dict(os.environ, {"LAYER_MOTION_OUTPUT":str(self.root)}):
            plugins,_ = run.discover(self.config)
            command = [sys.executable,plugins["sheets"].entry,"preview",self.home,"--title","<mark>"]
            subprocess.run(command,capture_output=True,check=True)
        html = (self.root/"preview"/"sheets"/"index.html").read_text(encoding="utf8")
        self.assertIn("a &amp; b.PNG",html)
        self.assertIn("&lt;mark&gt;",html)
        self.assertNotIn("hidden.jpg",html)
        self.assertNotIn("file.html",html)


if __name__=="__main__":
    unittest.main()
