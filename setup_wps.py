"""Per-user, offline registration for WPS Presentation. No administrator access."""
import argparse
import csv
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import xml.dom.minidom as dom

NAME = "LiquidSlideWPS"
VERSION = "1.0.0"
FOLDER = NAME + "_" + VERSION
MARKER = ".liquidslide-wps-managed"
ATTRS = {"name": NAME, "type": "wpp", "url": FOLDER, "version": VERSION,
         "enable": "enable_dev", "install": "null", "customDomain": ""}
SRC = Path(__file__).resolve().parent / "addin"
HOME = Path.home()
DATA = HOME / "Library/Containers/com.kingsoft.wpsoffice.mac/Data"


def check(ok, text):
    if not ok:
        raise ValueError(text)


def parse(data):
    text = data.decode("utf-8-sig")
    check("<!DOCTYPE" not in text and "<!ENTITY" not in text, "不支持含实体定义的配置。")
    doc = dom.parseString(data)
    check(doc.documentElement.tagName == "jsplugins", "已有配置的根元素不是 jsplugins。")
    check(not doc.encoding or doc.encoding.upper().replace("-", "") == "UTF8",
          "仅支持 UTF-8 配置。")
    return doc


def matches(doc):
    # Reject same-name online entries, alternate URLs and unknown versions.
    direct = [n for n in doc.documentElement.childNodes if n.nodeType == n.ELEMENT_NODE]
    found = [n for n in direct if n.getAttribute("name").lower() == NAME.lower()
             or n.getAttribute("url").rstrip("/").lower() == FOLDER.lower()]
    check(len(found) <= 1, "存在重复配置，请先确认来源。")
    if found:
        n = found[0]
        check(n.tagName == "jsplugin" and all(n.getAttribute(k) == ATTRS[k]
              for k in ("name", "type", "url", "version")), "发现其他同名配置，已停止。")
    return found


def windows_base():
    root = os.environ.get("APPDATA", "")
    check(root and Path(root).is_absolute(), "未找到 APPDATA。")
    data = Path(root).resolve()
    check(data.is_dir(), "当前用户应用数据目录不存在。")
    system = Path(os.environ["SystemRoot"]) / "System32"
    tasks = subprocess.run([str(system / "tasklist.exe"), "/FO", "CSV", "/NH"],
                           stdout=subprocess.PIPE, check=True)
    names = {row[0].lower() for row in csv.reader(tasks.stdout.decode("latin1").splitlines()) if row}
    check(names and any(n.endswith(".exe") for n in names), "无法检查 WPS 进程。")
    check(not names.intersection({"wps.exe", "et.exe", "wpp.exe", "wpspdf.exe", "wpsoffice.exe"}),
          "请先保存文件并完全退出 WPS（包括托盘），再重试。")
    base = data / "kingsoft" / "wps" / "jsaddons"
    check(data in base.resolve().parents, "加载项目录指向用户应用数据之外。")
    return base


def main():
    if sys.platform == "win32":
        for stream in (sys.stdout, sys.stderr):
            if stream is not None and hasattr(stream, "reconfigure"):
                stream.reconfigure(encoding="utf-8", errors="backslashreplace")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("install", "uninstall"))
    parser.add_argument("--fixture-root", type=Path, help="test only: temp folder with .fixture")
    args = parser.parse_args()
    if args.fixture_root:
        fixture = args.fixture_root.resolve()
        check((fixture / ".fixture").is_file(), "测试目录缺少 .fixture 标记。")
        base = fixture / "jsaddons"
    elif sys.platform == "win32":
        base = windows_base()
    else:
        check(sys.platform == "darwin", "仅支持 Windows 和 macOS。")
        check(os.geteuid() != 0, "请使用普通用户运行，无需 sudo。")
        check(DATA.is_dir(), "未找到 WPS for Mac 容器，请安装并至少打开过一次 WPS。")
        running = subprocess.run(["/usr/bin/pgrep", "-if", r"/(wpsoffice|wps office)\.app/Contents/MacOS/"],
                                 stdout=subprocess.DEVNULL)
        check(running.returncode == 1, "请保存文件并用 ⌘Q 完全退出 WPS，再重试。")
        base = DATA / ".kingsoft/wps/jsaddons"
        check(DATA.resolve() in base.resolve().parents, "插件目录指向容器之外，已停止。")
    install = args.operation == "install"
    source_files = ("index.html", "ribbon.xml", "panel.html", "platform.js", "wps.js")
    if install:
        check(all((SRC / s).is_file() for s in source_files), "加载项文件不完整，请完整解压安装包。")
        check(not SRC.is_symlink() and not any(p.is_symlink() for p in SRC.rglob("*")),
              "加载项目录中存在符号链接，已停止。")
        dom.parse(str(SRC / "ribbon.xml"))
    if not install and not base.exists():
        print("未找到此加载项，无需卸载。")
        return
    check(not base.is_symlink(), "插件目录为符号链接，已停止。")
    base.mkdir(parents=True, exist_ok=True)
    xml, target = base / "publish.xml", base / FOLDER
    check(not xml.is_symlink() and not target.is_symlink(), "目标是符号链接，已停止。")
    if sys.platform == "win32":
        for item in (base, xml, target):
            check(not item.exists() or not (item.lstat().st_file_attributes & 1024),
                  "检测到重解析点，已停止。")
    old = xml.read_bytes() if xml.exists() else None
    doc = parse(old if old is not None else b"<jsplugins/>")
    found = matches(doc)
    marker = target / MARKER
    if target.exists() or found:
        check(target.is_dir() and not marker.is_symlink() and marker.is_file()
              and marker.read_text(encoding="utf8") == NAME, "同名配置或目录不归本安装器管理，未做改动。")
    elif not install:
        print("未找到此加载项，无需卸载。")
        return
    if install and not found:
        node = doc.createElement("jsplugin")
        for key, value in ATTRS.items():
            node.setAttribute(key, value)
        doc.documentElement.appendChild(node)
    elif not install and found:
        doc.documentElement.removeChild(found[0])
    new = old if bool(found) == install else doc.toxml(encoding="utf-8")
    if new is not None:
        check(bool(matches(parse(new))) == install, "配置回读失败。")
    with tempfile.TemporaryDirectory(prefix=".ls-stage-", dir=str(base)) as work:
        stage = Path(work)
        if install:
            shutil.copytree(str(SRC), str(stage / "new"))
            (stage / "new" / MARKER).write_text(NAME, encoding="utf8")
        if new != old:
            (stage / "publish.xml").write_bytes(new)
            if old is not None:
                backup = base / ("publish.xml." + stage.name[1:] + ".bak")
                with backup.open("xb") as f:
                    f.write(old)
                print("原配置备份：", backup)
        check((xml.read_bytes() if xml.exists() else None) == old, "配置已被其他进程修改，请重试。")
        if target.exists():
            target.rename(stage / "old")
        try:
            if install:
                (stage / "new").rename(target)
            if new != old:
                os.replace(str(stage / "publish.xml"), str(xml))
        except BaseException:
            if install and target.exists():
                target.rename(stage / "rollback")
            if (stage / "old").exists():
                (stage / "old").rename(target)
            raise
    if args.fixture_root:
        print("测试目录配置检查完成：", args.operation)
    elif install:
        print("已写入加载项配置。启动 WPS 演示，打开演示文稿，检查 LiquidSlide 选项卡。若未显示，请到「工具 → WPS 加载项」启用 LiquidSlideWPS，确定后完全退出 WPS，再重新打开 PPT。")
    else:
        print("已移除 LiquidSlideWPS。请重新启动 WPS。")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print("操作未完成：", exc, file=sys.stderr)
        sys.exit(1)
