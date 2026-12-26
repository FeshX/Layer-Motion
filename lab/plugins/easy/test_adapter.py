"""Adapter tests independent of model weights, CUDA and any network API."""
import contextlib
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
from types import SimpleNamespace
import unittest
from unittest import mock

import adapter as run


class AdapterTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.job = self.root/"测试 work"
        self.job.mkdir()
        config = mock.patch.object(run, "CONFIG", self.root/"test.json")
        config.start()
        self.addCleanup(config.stop)

    def test_no_model_download_or_install_for_wrong_archive(self):
        archive = self.root/"wrong.7z"
        archive.write_bytes(b"wrong version")
        with mock.patch.object(run.subprocess,"run") as child:
            with self.assertRaisesRegex(ValueError,"SHA-256"):
                run.setup(SimpleNamespace(archive=archive))
            child.assert_not_called()

    def test_file_manifest_cannot_reference_neighbor(self):
        other = self.root/"external.py"
        other.write_text("x")
        sums = self.job/"SHA256SUMS.txt"
        sums.write_text(run.sha(other)+"  ../external.py\n")
        with mock.patch.object(run,"MANIFEST_HASH",run.sha(sums)):
            with self.assertRaisesRegex(ValueError,"路径|path"):
                run.verify(self.job)

    def test_id(self):
        self.assertEqual(run.validate_tag("my-test_2"),"my-test_2")
        for bad in (None,False,"..","X/../a","..\\a","/absolute","--flag","x"*65):
            with self.assertRaises(ValueError):
                run.validate_tag(bad)

    def test_local_runtime(self):
        scripts = self.root/"skill"/"easyvtuber-live2d"/"scripts"
        scripts.mkdir(parents=True)
        (scripts/"workflow.py").touch()
        with mock.patch.dict(os.environ,{"EASYVTS_HOME":str(self.root)},clear=True):
            found, env = run.runtime()
            self.assertEqual(found,scripts.resolve())
            self.assertEqual(env["TORCH_FORCE_WEIGHTS_ONLY_LOAD"],"1")
            self.assertEqual(Path(env["THA4_ROOT"]), self.root/"deps"/"tha4")
            self.assertNotIn("CUBISM_CORE",os.environ)

    def test_manual_pending_is_distinct_from_a_failed_command(self):
        task = self.job/"a.manual_task.json"
        run.save(task,{"expected_output_png":str(self.job/"out.png")})
        response = subprocess.CompletedProcess(["mock"],1,stderr=b"Manual backend active: test")
        with mock.patch.object(run,"runtime",return_value=(self.root,{})), \
             mock.patch.object(run.subprocess,"run",return_value=response), \
             contextlib.redirect_stdout(io.StringIO()) as log:
            with self.assertRaises(SystemExit) as exc:
                run.run("p1_parse_color_id",manual=self.job)
            self.assertEqual(exc.exception.code,3)
            self.assertEqual(json.loads(log.getvalue())["tasks"],[str(task)])
            response.stderr = b"bad file"
            with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(subprocess.CalledProcessError):
                run.run("p1_parse_color_id",manual=self.job)

    def test_image_is_offline_by_default_and_stops_before_missing_review(self):
        run.save(self.job/"source.json",dict(tag="a",route="image",tier="fullbody"))
        with mock.patch.object(run,"run") as child, contextlib.redirect_stdout(io.StringIO()):
            with mock.patch("sys.argv",["run.py","plan",str(self.job)]):
                run.main()
            a = child.call_args.args
            self.assertEqual(a[a.index("--backend")+1],"manual")
            self.assertEqual(child.call_args.kwargs["manual"],self.job)
            for tail in (["layers",str(self.job)],["plan",str(self.job),"--backend","gemini"]):
                with mock.patch("sys.argv",["run.py",*tail]), self.assertRaises(ValueError):
                    run.main()
            self.assertEqual(child.call_count,1)

    def test_custom_guide_is_specific_to_reference(self):
        file = self.root/"wrong.jpg"
        file.write_bytes(b"alien drawing")
        with self.assertRaisesRegex(ValueError,"不匹配|does not match"):
            run.guided(SimpleNamespace(action="image",guide="custom",job=self.root/"new",tag="custom",image=file))
        self.assertFalse((self.root/"new").exists())

    def test_reject_changed_psd_before_gpu_work(self):
        psd,_ = run.source(self.job,"custom")
        psd.parent.mkdir()
        psd.write_bytes(b"original")
        args = SimpleNamespace(job=self.job,tag="custom",reviewed_psd=run.sha(psd))
        psd.write_bytes(b"changed")
        with mock.patch.object(run,"run") as child, self.assertRaisesRegex(ValueError,"摘要|digest"):
            run.compile_model(args)
        child.assert_not_called()

    def test_new_art_requires_new_preview_and_package(self):
        psd,manifest = run.source(self.job,"a")
        psd.parent.mkdir()
        psd.write_bytes(b"first version")
        run.save(manifest,{"layers":[]})
        (self.job/"build").mkdir()
        run.save(self.job/"build"/"result.json",{
            "source_sha256":run.fingerprints(self.job,"a"),"variants":{"a":{"hard_failures":[]}}
        })
        psd.write_bytes(b"revision")
        with mock.patch.object(run,"run") as child:
            for command in (["pack",str(self.job),"--reviewed"],["preview",str(self.job)]):
                with mock.patch("sys.argv",["run.py",*command,"--tag","a"]), self.assertRaisesRegex(ValueError,"不符|does not match"):
                    run.main()
            child.assert_not_called()

    def test_previously_refined_layers_require_matching_evidence(self):
        psd = self.root/"refined.psd"
        psd.write_bytes(b"polished")
        (self.root/"refined_closed_mouth_composite.png").touch()
        manifest = self.root/"manifest.json"
        stamp = {"raw_psd_sha256":"raw","raw_manifest_sha256":"meta"}
        run.save(manifest,{"meta":{"edge_stage":stamp}})
        report = self.root/"edges"/"report.json"
        report.parent.mkdir()
        args = (psd,manifest,self.root/"original.png",self.job,"a")
        with mock.patch.object(run,"run") as child:
            with self.assertRaisesRegex(ValueError,"已精修|refined"):
                run.refine(*args)
            run.save(report,dict(stamp,roundtrip=True,psd_sha256="wrong"))
            with self.assertRaisesRegex(ValueError,"不匹配|does not match"):
                run.refine(*args)
            child.assert_not_called()
            run.save(report,dict(stamp,roundtrip=True,psd_sha256=run.sha(psd)))
            run.refine(*args)
            self.assertEqual([c.args[0] for c in child.call_args_list],["p1_qc_gate","workflow"])
            self.assertEqual((self.job/"p1"/"a.psd").read_bytes(),psd.read_bytes())


    def test_local_setup_preserves_extensions_and_accepts_scripts(self):
        scripts = self.root/"scripts"
        scripts.mkdir()
        (scripts/"workflow.py").touch()
        run.save(run.CONFIG,{"preview_script":"local.py"})
        with contextlib.redirect_stdout(io.StringIO()):
            run.setup(SimpleNamespace(archive=None,home=self.root,python=None))
        self.assertEqual(run.settings()["preview_script"],"local.py")
        with mock.patch.dict(os.environ,{},clear=True):
            self.assertEqual(run.runtime()[0],scripts.resolve())
            self.assertEqual(run.find_scripts(scripts),scripts)

    def test_guide_uses_exact_digest_and_only_local_config(self):
        script = self.root/"guide.py"
        script.touch()
        run.save(run.CONFIG,{"guides":{"sample":{"file":str(script.resolve()),"sha256":"abc"}}})
        self.assertEqual(run.select_guide("abc","auto"),("sample",script.resolve()))
        self.assertIsNone(run.select_guide("different","auto"))
        self.assertIsNone(run.select_guide("abc","off"))
        with self.assertRaisesRegex(ValueError,"不匹配|does not match"):
            run.select_guide("abc","missing")

    def test_static_preview_skips_private_renderer_and_runtime(self):
        review = self.job/"build"/"review"/"a"
        review.mkdir(parents=True)
        (review/"rest.png").touch()
        run.save(run.CONFIG,dict(preview_script="missing.py"))
        with mock.patch.dict(os.environ,{"LAYER_MOTION_OUTPUT":str(self.root)}), \
                mock.patch.object(run,"runtime",side_effect=AssertionError):
            page = run.preview(self.job,self.job/"build","a",{"soft_blocking":["test_warning"]},True)
        text = page.read_text(encoding="utf8")
        self.assertIn("test_warning",text)
        self.assertIn("rest.png",text)
        self.assertFalse((self.root/"preview"/"sheets").exists())

    def test_hard_failures_or_incomplete_reviews_block_pack(self):
        psd,manifest = run.source(self.job,"a")
        psd.parent.mkdir()
        psd.write_bytes(b"example")
        run.save(manifest,{"layers":[]})
        (self.job/"build").mkdir()
        ok = dict(hard_failures=[],soft_blocking=[],audit_failures=[],extended_failures=[],vts_sim_passed=True)
        for variant in ({},{"hard_failures":[],"vts_sim_passed":True},
                        {**ok,"hard_failures":["error"]},{**ok,"vts_sim_passed":False},
                        {**ok,"soft_blocking":["test"]},{**ok,"gate_bypass":{"bypassed":["x"]}}):
            run.save(self.job/"build"/"result.json",dict(source_sha256=run.fingerprints(self.job,"a"),
                                                         variants={"a":variant}))
            with mock.patch("sys.argv",["run.py","pack",str(self.job),"--reviewed","--tag","a"]), \
                 mock.patch.object(run,"run") as child,self.assertRaises(ValueError):
                run.main()
            child.assert_not_called()
        run.save(self.job/"build"/"result.json",dict(source_sha256=run.fingerprints(self.job,"a"),
                                                     variants={"a":ok}))
        with mock.patch("sys.argv",["run.py","pack",str(self.job),"--reviewed","--tag","a"]), \
             mock.patch.object(run,"run") as child,contextlib.redirect_stdout(io.StringIO()):
            run.main()
            self.assertEqual(child.call_args.args[0],"package_vts")

    def test_native_crash_is_visible_and_does_not_repeat_the_request(self):
        result = subprocess.CompletedProcess(["mock"],3221225477)
        with mock.patch.object(run,"runtime",return_value=(self.root,{})), \
             mock.patch.object(run.subprocess,"run",return_value=result) as child, \
             self.assertRaisesRegex(ValueError,"0xC0000005"):
            run.run("workflow")
        child.assert_called_once()


if __name__ == "__main__":
    unittest.main()
