"""Generate only the public chart derivatives; source files must stay private."""

import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np


def aggregate(t, signal, step):
    keys = np.floor(t / step).astype(int)
    boundaries = np.r_[0, np.flatnonzero(keys[1:] != keys[:-1]) + 1, len(t)]
    for a, b in zip(boundaries[:-1], boundaries[1:]):
        part = signal[a:b]
        yield keys[a] * step, round(float(part.mean()), 3), round(float(part.min()), 3), round(float(part.max()), 3)


def read_spectrum(path):
    number = lambda s: float(s.replace(",", "."))
    return np.loadtxt(path, delimiter=";", skiprows=1, usecols=(0, 1), converters=number, encoding="utf-8-sig")


def public_spectrum(pairs, scale):
    return [{"f": round(float(f) * 1e6, 4), "a": round(float(a) / scale, 5)} for f, a in pairs if 0 < f <= 0.0011]


def current_fallback(rows):
    xy = lambda t, value: f"{100 + t / 21_600 * 1012:.2f},{438 - value * 355:.2f}"
    low = " ".join(xy(t, lo) for t, _, lo, _ in rows)
    high = " ".join(xy(t, hi) for t, _, _, hi in reversed(rows))
    mean = " ".join(xy(t, value) for t, value, _, _ in rows)
    ticks = "".join(f'<text x="{100 + h * 1012 / 6:.2f}" y="465">{h}</text>' for h in range(7))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1160 507" role="img" aria-label="Corrente relativa da fase A, no recorte noturno de seis horas">
<rect width="1160" height="507" fill="#090c0e"/>
<path d="M100 83H1112V438H100Z M100 260.5H1112" fill="none" stroke="#293238" stroke-width="2"/>
<polygon points="{low} {high}" fill="#ffad59" opacity=".22"/>
<polyline points="{mean}" fill="none" stroke="#ffad59" stroke-width="2"/>
<g fill="#c8d1d5" text-anchor="middle" font-family="monospace" font-size="22">
<text x="580" y="44">Corrente relativa · fase A (Ia)</text><text x="65" y="90">1</text><text x="65" y="268">0,5</text><text x="65" y="440">0</text>{ticks}<text x="580" y="494">Tempo decorrido (h)</text>
</g></svg>\n'''


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for name in ("tool", "weekday", "weekend", "weekday-historical", "weekend-historical", "output"):
        p.add_argument(f"--{name}", type=Path, required=True)
    p.add_argument("--night-start", type=int, required=True, help="Elapsed seconds within the private weekday file")
    p.add_argument("--include-night-current", action="store_true", help="Also export the approved relative summary for phase A")
    args = p.parse_args()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(args.tool.resolve(strict=True)))
    from fft_csv import amplitude, load, regularize

    def capture(path, column="Pt"):
        return load(path, col_t="DataHora", col_x=column, dayfirst=True, dedup="mean", time_format="datetime", sep=";", decimal=",")

    weekday, weekend = capture(args.weekday), capture(args.weekend)
    scale = max(np.abs(weekday.x).max(), np.abs(weekend.x).max())
    if not np.isfinite(scale) or scale <= 0:
        raise ValueError("A escala relativa precisa ser finita e positiva.")
    begin, end = args.night_start, args.night_start + 6 * 3600
    if begin < 0 or end > weekday.t[-1]:
        raise ValueError("O recorte noturno precisa conter seis horas do registro.")
    mask = (weekday.t >= begin) & (weekday.t < end)
    power = {
        "dia-util": list(aggregate(weekday.t, weekday.x / scale, 60)),
        "fim-de-semana": list(aggregate(weekend.t, weekend.x / scale, 120)),
        "noite": list(aggregate(weekday.t[mask] - begin, weekday.x[mask] / scale, 10)),
    }
    current_summary = None
    if args.include_night_current:
        current = capture(args.weekday, "Ia")
        if not np.array_equal(current.t, weekday.t) or current.invalid != weekday.invalid:
            raise ValueError("Pt e Ia não compartilham a mesma base de tempo; revise o recorte antes de exportar.")
        night_ia = current.x[mask]
        current_scale = np.abs(night_ia).max()
        if not np.isfinite(current_scale) or current_scale <= 0:
            raise ValueError("Escala inválida para a corrente da fase A.")
        if np.any(night_ia < 0):
            raise ValueError("Há valores negativos de Ia; revise a grandeza e a escala antes de exportar.")
        current_summary = list(aggregate(current.t[mask] - begin, night_ia / current_scale, 10))
        if [row[0] for row in current_summary] != [row[0] for row in power["noite"]]:
            raise ValueError("Os blocos de Pt e Ia não estão alinhados.")
    spectra = {}
    for name, data, history, step, gap in (
        ("dia-util", weekday, args.weekday_historical, 5, 60),
        ("fim-de-semana", weekend, args.weekend_historical, 60, 180),
    ):
        grid = regularize(data.t, data.x, step=step, method="mean", max_gap=gap)
        frequencies, magnitudes, *_ = amplitude(grid.x, grid.step, window="hann", detrend="mean")
        spectra[name] = {
            "historical": public_spectrum(read_spectrum(history), scale),
            "recomputed": public_spectrum(zip(frequencies, magnitudes), scale),
        }

    args.output.mkdir(parents=True, exist_ok=True)
    summaries = {f"potencia-{name}": rows for name, rows in power.items()}
    if current_summary is not None:
        summaries["corrente-ia-noite"] = current_summary
    for name, rows in summaries.items():
        with (args.output / f"{name}.csv").open("w", newline="", encoding="utf-8") as out:
            writer = csv.writer(out, lineterminator="\n")
            writer.writerow(("t", "mean", "min", "max"))
            writer.writerows(rows)
        print(f"{name}: {len(rows)} intervalos")
    for name, spectrum in spectra.items():
        (args.output / f"espectro-{name}.json").write_text(json.dumps(spectrum, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"espectro-{name}: {len(spectrum['historical'])} e {len(spectrum['recomputed'])} bins")
    if current_summary is not None:
        (args.output / "corrente-ia-noite.svg").write_text(current_fallback(current_summary), encoding="utf-8")


if __name__ == "__main__":
    main()
