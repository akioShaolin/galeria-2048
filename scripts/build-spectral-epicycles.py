"""Regenerate Galeria's Fourier asset without copying its private source SVG."""

import argparse
from pathlib import Path
from runpy import run_path


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("svg_dir", type=Path)
    args.add_argument("output", type=Path)
    options = args.parse_args()
    cli = run_path(str(Path(__file__).with_name("svg-to-fourier.py")))
    cli["main"]([str(options.svg_dir / "galeria.svg"), str(options.output)])
