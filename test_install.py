"""Exercise the installer without accessing WPS."""
from pathlib import Path
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    (root / ".fixture").touch()
    base = root / "jsaddons"
    base.mkdir()
    xml = base / "publish.xml"
    xml.write_bytes(b'<jsplugins><jsplugin name="Other"/></jsplugins>')
    for op in ("install", "install", "uninstall", "uninstall"):
        subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("setup_wps.py")),
                        op, "--fixture-root", temp], check=True)
        names = [n.get("name") for n in ET.parse(xml).getroot()]
        installed = op == "install"
        assert names == (["Other", "LiquidSlideWPS"] if installed else ["Other"])
        assert (base / "LiquidSlideWPS_1.0.0/panel.html").is_file() == installed
