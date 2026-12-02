"""Export complex, independent SVG path contours for Fourier synthesis."""

import argparse
import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from xml.etree import ElementTree as ET

import numpy as np
from svgpathtools import parse_path
from svgpathtools.parser import parse_transform

N_POINTS = 10_000
XLINK_HREF = "{http://www.w3.org/1999/xlink}href"


@dataclass
class Contour:
    color: str | None
    closed: bool
    samples: np.ndarray


def tag(element):
    return element.tag.rsplit("}", 1)[-1]


def translated(x, y):
    return np.array([[1, 0, x], [0, 1, y], [0, 0, 1]], dtype=float)


def apply_matrix(points, matrix):
    result = matrix @ np.array([points.real, points.imag, np.ones(len(points))])
    return result[0] + 1j * result[1]


def split_paths(data):
    """Split on moveto commands, including coincident or relative moves."""
    cursor = 0j
    for part in re.split(r"(?=[Mm])", data.strip()):
        if not part.strip():
            continue
        path = parse_path(part, current_pos=cursor)
        if len(path):
            cursor = path.end
            yield path, bool(re.search(r"[Zz]\s*$", part))
        else:
            coordinates = re.findall(r"[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?", part)
            if len(coordinates) == 2:
                delta = complex(*map(float, coordinates))
                cursor = cursor + delta if part[0] == "m" else delta


def read_svg(svg):
    root = ET.parse(svg).getroot()
    if tag(root) != "svg" or "viewBox" not in root.attrib:
        raise ValueError("Expected a root SVG with a viewBox.")
    view_box = list(map(float, re.split(r"[\s,]+", root.attrib["viewBox"].strip())))
    if len(view_box) != 4 or not all(map(math.isfinite, view_box)) or min(view_box[2:]) <= 0:
        raise ValueError("Invalid viewBox.")
    by_id = {node.get("id"): node for node in root.iter() if node.get("id")}
    contours = []

    def visit(node, matrix, color=None, active=(), referenced=False):
        name = tag(node)
        if name in {"defs", "title", "desc", "metadata"} or (name == "symbol" and not referenced):
            return
        style = dict(pair.split(":", 1) for pair in node.get("style", "").split(";") if ":" in pair)
        style = {key.strip(): value.strip() for key, value in style.items()}
        if style.get("display", node.get("display")) == "none":
            return
        if "transform" in style:
            raise ValueError("Export CSS transforms as SVG transform attributes.")
        matrix = matrix @ parse_transform(node.get("transform"), strict=True)
        color = style.get("fill", node.get("fill", color))
        if name == "use":
            href = node.get("href") or node.get(XLINK_HREF) or ""
            target = href[1:] if href.startswith("#") else ""
            if target not in by_id or target in active:
                raise ValueError("Only valid, non-cyclic local SVG use references are supported.")
            matrix = matrix @ translated(float(node.get("x", 0)), float(node.get("y", 0)))
            visit(by_id[target], matrix, color, (*active, target), referenced=True)
        elif name == "path":
            for path, closed in split_paths(node.attrib["d"]):
                contours.append((path, closed, matrix, color))
        elif name == "g" or node is root or (name == "symbol" and "viewBox" not in node.attrib):
            for child in node:
                visit(child, matrix, color, active)
        else:
            raise ValueError(f"Unsupported SVG element: {name}; export geometry as paths.")

    visit(root, np.eye(3))
    return view_box, contours


def sample_paths(shapes, count):
    """Resample each path by polyline arc length in transformed coordinates."""
    for path, closed, matrix, color in shapes:
        pieces = [np.array([segment.point(j / 256) for j in range(256)]) for segment in path]
        dense = apply_matrix(np.r_[*pieces, path.end], matrix)
        distances = np.r_[0, np.cumsum(np.abs(np.diff(dense)))]
        unique = np.r_[True, np.diff(distances) > 1e-12]
        distances, dense = distances[unique], dense[unique]
        if distances[-1] < 1e-8:
            continue
        arc = np.arange(count) * distances[-1] / count
        if not closed:
            # Travel to the end at t=.5 and retrace to the start, without a jump.
            arc = 2 * np.minimum(arc, distances[-1] - arc)
        samples = np.interp(arc, distances, dense.real) + 1j * np.interp(arc, distances, dense.imag)
        yield Contour(color, closed, samples)


def coefficients(samples, max_order):
    if not 0 <= max_order <= (len(samples) - 1) // 2:
        raise ValueError("Maximum order must be between 0 and (sample count - 1) // 2.")
    transformed = np.fft.fft(samples) / len(samples)
    return {k: transformed[k % len(samples)] for k in range(-max_order, max_order + 1)}


def synthesize(terms, t):
    return sum((c * np.exp(2j * np.pi * k * t) for k, c in terms.items()), 0j)


def pack(asset_view_box, contours, max_order):
    packed = []
    for i, contour in enumerate(contours, 1):
        terms = coefficients(contour.samples, max_order)
        packed.append({
            "id": f"contour-{i:02}", "closed": contour.closed, "color": contour.color,
            "sampleCount": len(contour.samples),
            "coefficients": [[k, round(c.real, 10), round(c.imag, 10)] for k, c in terms.items()],
        })
    if not packed:
        raise ValueError("No drawable contours found.")
    return {"schemaVersion": 1, "viewBox": asset_view_box, "orientation": "x-right-y-down",
            "scale": 1, "translation": [0, 0], "maxOrder": max_order, "contours": packed}


def equation(terms):
    def expression(component):
        pieces = [f"{component(terms[0]):.10g}"]
        for k, c in terms.items():
            if not k or abs(c) < 1e-10:
                continue
            angle = f"{k}\\cdot 2\\pi t"
            if component is real:
                pieces.append(f"({c.real:.8g}\\cos({angle}) - ({c.imag:.8g})\\sin({angle}))")
            else:
                pieces.append(f"({c.real:.8g}\\sin({angle}) + ({c.imag:.8g})\\cos({angle}))")
        return " + ".join(pieces)
    return f"({expression(real)}, {expression(imag)})"


def real(value):
    return value.real


def imag(value):
    return value.imag


def preview(contours, max_order):
    import matplotlib.pyplot as plt
    from matplotlib.animation import FuncAnimation

    fig, ax = plt.subplots()
    ax.set_aspect("equal")
    ax.invert_yaxis()
    for contour in contours:
        ax.plot(contour.samples.real, contour.samples.imag, alpha=.18)
    traces = [ax.plot([], [])[0] for _ in contours]
    vectors = [ax.plot([], [], color="gray", alpha=.5, linewidth=.75)[0] for _ in contours]
    times = np.linspace(0, 1, 400)
    terms = [coefficients(c.samples, max_order) for c in contours]
    curves = [synthesize(s, times if c.closed else times / 2) for s, c in zip(terms, contours)]

    def draw(frame):
        for contour, trace, arm, curve, series in zip(contours, traces, vectors, curves, terms):
            trace.set_data(curve.real[:frame+1], curve.imag[:frame+1])
            t = times[frame] * (1 if contour.closed else .5)
            ranked = sorted(((k, c) for k, c in series.items() if k), key=lambda item: -abs(item[1]))
            chain = np.cumsum([series[0], *(c * np.exp(2j * np.pi * k * t) for k, c in ranked)])
            arm.set_data(chain.real, chain.imag)
        return [*traces, *vectors]

    animation = FuncAnimation(fig, draw, frames=len(times), interval=16, repeat=False, blit=True)
    plt.show()
    return animation


def main(argv=None):
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("svg", type=Path)
    args.add_argument("output", type=Path)
    args.add_argument("--points", type=int, default=N_POINTS, help="samples per independent contour")
    args.add_argument("--max-order", type=int, default=120, help="retain all signed orders between -K and +K")
    args.add_argument("--equations", type=Path, help="optional human-readable equation output")
    args.add_argument("--preview", action="store_true", help="preview contours and vectors using Matplotlib")
    options = args.parse_args(argv)
    if not 0 <= options.max_order <= (options.points - 1) // 2 or options.points < 3:
        args.error("require at least 3 samples and 2K+1 <= samples")
    resolved = [p.resolve() for p in [options.svg, options.output, options.equations] if p]
    if len(resolved) != len(set(resolved)):
        args.error("input and outputs must refer to separate files")
    view_box, paths = read_svg(options.svg)
    contours = list(sample_paths(paths, options.points))
    asset = pack(view_box, contours, options.max_order)
    options.output.write_text(json.dumps(asset, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    if options.equations:
        options.equations.write_text("\n".join(equation(coefficients(c.samples, options.max_order))
                                               for c in contours) + "\n", encoding="utf-8")
    if options.preview:
        preview(contours, options.max_order)


if __name__ == "__main__":
    main()
