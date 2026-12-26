"""Windows desktop front end for the same steps exposed to local agents."""
from pathlib import Path
from queue import Queue, Empty
import os
import subprocess
import sys
import threading
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
import uuid
import webbrowser

import language
from language import tr
from run import HERE, LAB, discover, read, save, sha, validate_tag

OUTPUT = LAB/"output"
def current_file(plugin):
    return OUTPUT/(validate_tag(plugin)+"-current.json")


def choose(title, patterns):
    path = filedialog.askopenfilename(title=title, filetypes=[(title,patterns)])
    return Path(path) if path else None


def open_local(path):
    path = path.resolve()
    if not path.exists():
        raise ValueError(tr("找不到文件 ") + str(path))
    if os.name=="nt" and path.suffix!=".html":
        os.startfile(path)
    else:
        webbrowser.open(path.as_uri()+("?lang="+language.code if path.suffix==".html" else ""))


class Studio:
    def __init__(self, app):
        self.app = app
        app.geometry("960x710")
        app.minsize(900,640)
        self.busy = False
        self.events = Queue()
        self.active = None
        self.buttons = []
        self.plugins, default = discover()
        self.plugin = tk.StringVar(value=default)
        self.capabilities = {}
        self.folder_button = None
        self.message = tk.StringVar(value=tr("请选择正面立绘，或打开已有任务"))
        self.path = tk.StringVar(value=tr("未选择任务"))
        self.tier = tk.StringVar()
        self.layout(False)
        app.protocol("WM_DELETE_WINDOW", self.close)
        app.after(120,self.drain)

    def layout(self,bust):
        app=self.app
        app.title("See Through Studio    /    2D & 3D")
        self.tier.set(tr("胸像") if bust else tr("全身"))
        self.buttons.clear()
        self.capabilities.clear()
        frame = ttk.Frame(app,padding=20)
        self.frame=frame
        frame.pack(fill="both",expand=True)
        title = ttk.Frame(frame)
        title.pack(fill="x")
        ttk.Label(title,text="See Through Studio   /   2D & 3D",font=("Microsoft YaHei UI",18,"bold")).pack(side="left")
        self.languages=ttk.Combobox(title,state="readonly",width=18,values=("系统 / System","简体中文","English"))
        self.languages.current(language.CHOICES.index(language.choice))
        self.languages.pack(side="right")
        self.languages.bind("<<ComboboxSelected>>",self.change_language)
        top = ttk.Frame(frame)
        top.pack(fill="x",pady=(8,12))
        ttk.Label(top,text=tr("制作插件"),width=12).pack(side="left")
        self.selector = ttk.Combobox(top,textvariable=self.plugin,values=list(self.plugins),state="readonly",width=16)
        self.selector.pack(side="left",padx=3)
        self.selector.bind("<<ComboboxSelected>>",lambda _:self.change_plugin())
        self.info = ttk.Label(top)
        self.info.pack(side="left",padx=8)
        ttk.Button(top,text=tr("摆动实验"),command=lambda:self.guard(lambda:open_local(HERE/"index.html"))).pack(side="right")
        requires = {tr("任务状态"):"status",tr("工具目录…"):"setup",tr("便携包…"):"setup",tr("选择 Python"):"setup",tr("环境检查"):"doctor",
                    tr("正面立绘…"):"image",tr("分层 PSD…"):"psd",tr("定位"):"plan",tr("部件归属…"):"ownership",
                    tr("检查前发"):"bangs",tr("完成分层"):"layers",tr("蒸馏并编译"):"build",tr("生成预览"):"preview",tr("打包 VTS"):"pack"}
        def row(title, items):
            line = ttk.Frame(frame)
            line.pack(fill="x",pady=4)
            ttk.Label(line,text=title,width=12).pack(side="left")
            for label,cmd in items:
                b = ttk.Button(line,text=label,command=lambda fn=cmd:self.guard(fn))
                b.pack(side="left",expand=True,fill="x",padx=3,ipady=4)
                self.buttons.append(b)
                if label==tr("打开任务…"):
                    self.folder_button = b
                self.capabilities[b] = requires.get(label)
            return line
        row(tr("环境"),[(tr("工具目录…"),self.home),(tr("便携包…"), self.setup),(tr("选择 Python"),self.environment),
                   (tr("环境检查"),lambda:self.launch([["doctor"]])),(tr("打开说明"),lambda:open_local(HERE/"README.md" if language.code=="zh" else LAB.parent/"README.md"))])
        line = row(tr("新建 / 打开"),[(tr("正面立绘…"),self.image),(tr("分层 PSD…"),self.psd),(tr("打开任务…"),self.load)])
        ttk.Combobox(line,textvariable=self.tier,state="readonly",values=[tr("全身"),tr("胸像")],width=10).pack(side="right",padx=3)
        row(tr("通用拆层"),[(tr("定位"),lambda:self.step("plan")),(tr("部件归属…"),self.plan),
                       (tr("检查前发"),lambda:self.step("bangs")),(tr("完成分层"),lambda:self.step("layers"))])
        row(tr("模型"),[(tr("查看分层"),self.inspect),(tr("蒸馏并编译"),self.build),
                    (tr("生成预览"),self.preview),(tr("打包 VTS"),self.pack)])
        row(tr("文件"),[(tr("任务状态"),lambda:self.launch([["status",self.job()]])),(tr("任务目录"),lambda:open_local(self.job())),(tr("审查结果"),lambda:open_local(self.job()/"build"/"review"/self.tag())),
                    (tr("打开 VTS 包目录"),lambda:open_local(self.job()/"release")),
                    ("2D / 2.5D",lambda:open_local(LAB.parent/"demo"/"anger"/"index.html"))])
        ttk.Separator(frame).pack(fill="x",pady=9)
        ttk.Label(frame,textvariable=self.path,foreground="#485b76",wraplength=735).pack(anchor="w")
        ttk.Label(frame,textvariable=self.message,font=("Microsoft YaHei UI",10,"bold"),wraplength=745).pack(anchor="w",pady=5)
        self.bar=ttk.Progressbar(frame,mode="indeterminate")
        self.bar.pack(fill="x",pady=(0,8))
        self.log=tk.Text(frame,height=8,bg="#172131",fg="#e1ecff",font=("Consolas",10),
                         state="disabled",relief="flat",wrap="word",padx=10,pady=8)
        self.log.pack(fill="both",expand=True)
        self.change_plugin()
        self.write(tr("只接入可信插件。Easy 默认本机手动回填 PNG。未安装制作工具也可以打开「摆动实验」。"))

    def change_language(self,event=None):
        if self.busy:
            return
        bust=self.tier.get()==tr("胸像")
        mode=language.CHOICES[self.languages.current()]
        old_log=self.log.get("1.0","end-1c").splitlines()
        self.guard(lambda:language.select(mode))
        self.frame.destroy()
        self.layout(bust)
        if len(old_log)>1:
            self.write("\n".join(old_log[1:]))

    def change_plugin(self):
        plugin = self.plugins[self.plugin.get()]
        previous = self.active
        self.active = None
        self.path.set(tr("未选择任务"))
        self.message.set(tr("请检查插件环境，然后新建或打开任务。"))
        self.info.configure(text=f"{tr(plugin.name)}   ·   {len(plugin.actions)}"+tr(" 项操作"))
        self.folder_button.configure(text=tr("打开目录…") if plugin.input=="directory" else tr("打开任务…"))
        if plugin.input=="directory":
            self.message.set(tr("打开含分层 PSD 和清单的任务目录，点击「生成预览」查看浮雕。") if plugin.id=="relief"
                             else tr("打开存放图片的目录，然后点击「生成预览」。"))
        self.enable_actions()
        if plugin.id=="relief" and previous and (previous/"p1").is_dir():
            self.activate(previous)
            return
        path = current_file(plugin.id)
        if path.is_file():
            try:
                saved = read(path)
                if saved.get("plugin","easy")==plugin.id:
                    self.activate(Path(saved["job"]),remember=False)
            except (OSError,TypeError,KeyError,ValueError,AttributeError):
                self.write(tr("无法恢复上次任务，请重新打开目录。"))

    def enable_actions(self):
        plugin = self.plugins[self.plugin.get()]
        actions = plugin.actions
        for button, required in self.capabilities.items():
            enabled = not required or required in actions
            if plugin.input=="directory" and button["text"] in (tr("查看分层"),tr("审查结果"),tr("打开 VTS 包目录")):
                enabled = False
            button.state(["!disabled" if enabled else "disabled"])
        self.selector.configure(state="readonly")
        self.languages.configure(state="readonly")

    def guard(self,fn):
        try:
            fn()
        except (ValueError,KeyError,OSError) as err:
            messagebox.showerror(tr("无法继续"),str(err))

    def close(self):
        if not self.busy:
            self.app.destroy()
        else:
            self.message.set(tr("任务仍在执行，完成后即可关闭窗口。"))

    def write(self,text):
        self.log.configure(state="normal")
        self.log.insert("end",text.rstrip()+"\n")
        self.log.see("end")
        self.log.configure(state="disabled")

    def activate(self,path,remember=True):
        if not path.is_dir():
            return
        if self.plugins[self.plugin.get()].input=="directory":
            tag = path.name
        elif (path/"source.json").is_file():
            tag = validate_tag(read(path/"source.json")["tag"])
        else:
            return
        self.active = path.resolve()
        self.path.set(str(self.active))
        if remember:
            OUTPUT.mkdir(exist_ok=True)
            save(current_file(self.plugin.get()),{"job":str(self.active),"plugin":self.plugin.get()})
        self.message.set(tr("已打开任务 · ")+tag)

    def load(self):
        folder = self.plugins[self.plugin.get()].input=="directory"
        path=filedialog.askdirectory(title=tr("选择图片目录") if folder else tr("选择含 source.json 的任务目录"))
        if path:
            if not folder and not (Path(path)/"source.json").is_file():
                raise ValueError(tr("请选择任务根目录。"))
            self.activate(Path(path))

    def job(self):
        if not self.active:
            raise ValueError(tr("请先新建或打开任务。"))
        return self.active

    def tag(self):
        return validate_tag(read(self.job()/"source.json")["tag"])

    def launch(self,commands,after=None):
        if self.busy:
            return
        key=self.plugin.get()
        self.selector.configure(state="disabled")
        self.languages.configure(state="disabled")
        self.busy=True
        self.after=after
        self.bar.start(20)
        self.message.set(tr("正在执行 · ")+commands[0][0])
        for b in self.buttons:
            b.state(["disabled"])
        def worker():
            code=1
            try:
                for cmd in commands:
                    env=dict(os.environ,SEE_THROUGH_LANG=language.code,PYTHONUTF8="1",PYTHONIOENCODING="utf-8",PYTHONUNBUFFERED="1")
                    with subprocess.Popen([sys.executable,str(HERE/"run.py"),"--plugin",key,*map(str,cmd)],env=env,
                             stdout=subprocess.PIPE,stderr=subprocess.STDOUT,encoding="utf-8",errors="replace") as child:
                        for line in child.stdout:
                            self.events.put(line)
                        code=child.wait()
                    if code:
                        break
            except OSError as err:
                code=1
                self.events.put(str(err))
            finally:
                self.events.put(code)
        threading.Thread(target=worker,daemon=True).start()

    def drain(self):
        try:
            for _ in range(50):
                line=self.events.get_nowait()
                if isinstance(line,str):
                    self.write(line)
                    continue
                self.busy=False
                self.bar.stop()
                self.enable_actions()
                if line==0:
                    self.message.set(tr("已完成，详细结果见下方日志。"))
                    if self.after:
                        self.guard(self.after)
                elif line==3:
                    self.message.set(tr("等待回填 PNG · 在任务目录按 manual_task.json 操作，再点击同一步骤。"))
                elif self.active and (self.active/"build"/"result.json").is_file():
                    self.message.set(tr("请查看审查结果。仅有软性提示时可生成试用预览。"))
                else:
                    self.message.set(tr("当前步骤未完成，请检查日志。"))
        except Empty:
            pass
        self.app.after(100,self.drain)

    def home(self):
        path=filedialog.askdirectory(title=tr("选择已安装的制作工具目录"))
        if path:
            self.launch([["setup","--home",path]])

    def setup(self):
        path=choose(tr("本地便携包"),"*.7z")
        if path:
            self.launch([["setup",path]])

    def environment(self):
        path=choose(tr("含 NumPy、SciPy、OpenCV、Pillow 和 PyTorch 的 Python"),"*.exe")
        if path:
            self.launch([["setup","--python",path]])

    def image(self,path=None):
        path=path or choose(tr("选择正面图"),"*.png *.jpg *.jpeg *.webp")
        if not path:
            return
        job=OUTPUT/(self.plugin.get()+"-"+uuid.uuid4().hex[:10])
        cmd=["image",job,path,"--tier","head" if self.tier.get()==tr("胸像") else "fullbody"]
        self.launch([cmd],lambda:self.activate(job))

    def psd(self):
        psd=choose(tr("选择扁平分层 PSD"),"*.psd")
        if not psd:
            return
        manifest=psd.with_name("layers_manifest_"+psd.stem+".json")
        if not manifest.exists():
            manifest=choose(tr("选择对应图层清单"),"*.json")
        original=choose(tr("选择同画布正面透明原稿"),"*.png") if manifest else None
        if original:
            job=OUTPUT/(self.plugin.get()+"-"+uuid.uuid4().hex[:10])
            self.launch([["psd",job,psd,manifest,original]],lambda:self.activate(job))

    def plan(self):
        job=self.job()
        work=job/"p1"/"work"
        if not (work/"ownership.template.json").is_file():
            raise ValueError(tr("请先完成「定位」，再检查部件归属。"))
        path=filedialog.askopenfilename(title=tr("选择已确认的 ownership.json"),initialdir=work,
                                        filetypes=[(tr("部件归属"),"*.json")])
        if path:
            self.launch([["ownership",job,path]])

    def step(self,step):
        job=self.job()
        work=job/"p1"/"work"
        if read(job/"source.json")["route"]!="image":
            raise ValueError(tr("此任务已经分层，请直接点击「查看分层」。"))
        if step=="layers" and (work/"w1_hair_m0_review.png").is_file():
            if not messagebox.askyesno(tr("检查前发"),tr("已核对前发轮廓、发饰及遮挡关系，继续完成分层？")):
                return
        def review():
            if step=="plan":
                self.message.set(tr("核对定位图，将 ownership.template.json 另存为 ownership.json，确认无误后填写 reviewed。"))
                open_local(work)
                open_local(work/"color_id_preview.png")
            elif step=="bangs":
                open_local(work/"w1_hair_m0_review.png")
            else:
                self.inspect()
        self.launch([[step,job]],review)

    def inspect(self):
        path=self.job()/"p1"
        open_local(path/(self.tag()+"_closed_mouth_composite.png"))
        open_local(path/"qc")

    def build(self):
        job=self.job()
        psd=job/"p1"/(self.tag()+".psd")
        if (job/"build").exists():
            raise ValueError(tr("为保留旧结果，请用命令行 --build 新名称 另建版本。"))
        if messagebox.askyesno(tr("分层复核"),tr("已查看分层合成图与 400% 边缘切片，开始构建？\n请核对插件及权重许可。THA4 预训练权重仅限非商用。")):
            self.launch([["build",job,"--reviewed-psd",sha(psd)]])

    def preview(self):
        page=OUTPUT/"preview"/self.plugin.get()/"index.html"
        old=page.stat().st_mtime_ns if page.is_file() else None
        def view():
            if not page.is_file() or page.stat().st_mtime_ns==old:
                raise ValueError(tr("插件没有生成新的预览文件。"))
            open_local(page)
        self.launch([["preview",self.job()]],view)

    def pack(self):
        job=self.job()
        if (job/"release"/(self.tag()+"_VTS.zip")).is_file():
            self.message.set(tr("已有同名包，已保留并打开所在目录。"))
            open_local(job/"release")
            return
        if messagebox.askyesno(tr("打包复核"),tr("已核对九姿态、眼口、头发物理和遮挡报告？\n上游审核未通过时不会打包。")):
            self.launch([["pack",job,"--reviewed"]],lambda:open_local(job/"release"))


if __name__=="__main__":
    root=tk.Tk()
    ui=Studio(root)
    if len(sys.argv)>1:
        target = Path(sys.argv[1])
        if target.is_dir():
            root.after(50,lambda:ui.guard(lambda:ui.activate(target)))
        elif "image" in ui.plugins[ui.plugin.get()].actions:
            root.after(50,lambda:ui.guard(lambda:ui.image(target)))
    root.mainloop()
