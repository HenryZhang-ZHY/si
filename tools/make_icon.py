"""Render the app icon from assets/icon.svg to icon.png.

The SVG is the master artwork; this script rasterizes it at 1024×1024 for NSH
packaging. Requires `rsvg-convert` (librsvg) on PATH.
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "icon.svg"
OUTPUT = ROOT / "icon.png"
SIZE = 1024


def main() -> None:
    tool = shutil.which("rsvg-convert")
    if tool is None:
        sys.exit("make_icon: rsvg-convert (librsvg) is required to render assets/icon.svg")
    subprocess.run(
        [tool, "-w", str(SIZE), "-h", str(SIZE), str(SOURCE), "-o", str(OUTPUT)],
        check=True,
    )
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({SIZE}x{SIZE}) from {SOURCE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
