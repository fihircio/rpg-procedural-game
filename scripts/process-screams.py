#!/usr/bin/env python3
"""Process the owner's scream recording into the game's recorded professor scream layers.

The source recording is one voice performing several screams (the .m4a stays outside the
repo — only the processed clips are committed). This script:

  1. cuts the recording into takes at the natural pauses (one long wail, three medium
     screams, four short shrieks),
  2. pitches each take per professor so the scream sits with that professor's voice
     (Halden lowest/deepest → Lindqvist highest; rubberband keeps the duration),
  3. shapes the waveform to the game's voice-clip spec — 48 kHz mono, voice-band EQ,
     RMS compression and a soft peak limiter so every scream lands at a consistent,
     hot loudness (peak ≈ -0.3 dBFS, RMS ≈ -13 dBFS; the TTS clips range -18…-28 dB
     RMS, so the raw screams cut through them) — plus clean fades, no clicks,
  4. writes 12 clips to public/voices/:

        rec_<profId>_shriek.mp3   the tongue latches on      (short, 0.44–0.62 s)
        rec_<profId>_scream.mp3   dragged toward the maw     (mid, 0.8–1.2 s)
        rec_<profId>_dying.mp3    the chomp — dying wail     (long, 1.9–2.7 s)

The prologue breakout layers these over the professors' TTS words (and the gulp),
mixed through the voice limiter — see PrologueBreakout.tsx / README.

Requirements:
    Python 3.9+ with numpy
    ffmpeg on PATH, built with libmp3lame and rubberband
    the recording file (path passed with --source; not shipped in the repo)

Usage:
    python scripts/process-screams.py --source "C:/Users/you/Documents/Sound Recordings/Recording.m4a"
    python scripts/process-screams.py --source ... --list
    python scripts/process-screams.py --source ... --only park        (one professor)
    python scripts/process-screams.py --source ... --only dying       (one type)
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "public" / "voices"
SR = 48000

# ---------------------------------------------------------------------------
# Takes cut from the recording (seconds). Boundaries sit in the quiet gaps
# between the performer's screams; each crop gets a little pre-roll + tail.
# ---------------------------------------------------------------------------
TAKES: dict[str, tuple[float, float]] = {
    "long": (0.22, 2.90),    # the 2.7 s sustained wail
    "mid_a": (3.15, 4.06),   # sharp, brightest scream
    "mid_b": (4.21, 5.45),   # longer, lower medium scream
    "mid_c": (6.39, 7.20),   # medium scream
    "short_a": (5.65, 6.27),  # short low "shriek"
    "short_b": (8.47, 8.91),  # very short
    "short_c": (9.29, 9.81),  # short
    "short_d": (9.92, 10.41),  # short, runs to the end of the file
}

# Per-professor cast: pitch ratio (formants and pitch move together) and which
# take each scream type uses. Halden is the lowest/deepest, Park the highest,
# Lindqvist a touch sharp; Osei sits in the middle.
PROFESSORS: list[dict] = [
    {"id": "halden", "pitch": 0.86, "shriek": "short_a", "scream": "mid_b", "dying": "long"},
    {"id": "osei", "pitch": 0.95, "shriek": "short_c", "scream": "mid_a", "dying": "long", "dying_trim": (0.04, 2.44)},
    {"id": "park", "pitch": 1.04, "shriek": "short_b", "scream": "mid_c", "dying": "long", "dying_trim": (0.0, 2.10)},
    {"id": "lindqvist", "pitch": 1.08, "shriek": "short_d", "scream": "mid_a", "scream_trim": (0.0, 0.78), "dying": "long", "dying_trim": (0.12, 2.55)},
]

TYPES = ("shriek", "scream", "dying")

# Waveform targets — the game's "threshold": loud, consistent, no clipping.
TARGET_RMS_DB = {"shriek": -13.5, "scream": -13.0, "dying": -12.5}
PEAK_CEILING = 0.97          # -0.26 dBFS, matches the hottest TTS clips (park_eaten 0.98)
COMP_THRESHOLD_DB = -20.0    # compressor starts here
COMP_RATIO = 3.5
MP3_BITRATE = "64k"          # 48 kHz mono; TTS clips are 48 kbps, recorded screams get a bit more headroom


def run(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def decode_source(src: Path) -> np.ndarray:
    """Decode any audio file to float32 mono 48 kHz."""
    p = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(src), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
        check=True,
        capture_output=True,
    )
    x = np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)
    if len(x) < SR * 0.5:
        raise SystemExit(f"could not decode audio from {src}")
    return x


def write_wav(path: Path, x: np.ndarray) -> None:
    y = np.clip(x, -1.0, 1.0)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((y * 32767.0).astype(np.int16).tobytes())


def read_wav(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0
    return x


def moving_stats(x: np.ndarray, win_s: float) -> tuple[np.ndarray, np.ndarray]:
    """Per-sample (approx) RMS and peak envelopes via a centred moving window."""
    n = max(1, int(win_s * SR))
    sq = x * x
    cs = np.concatenate([[0.0], np.cumsum(sq)])
    rms = np.sqrt(np.maximum((cs[n:] - cs[:-n]) / n, 0.0))
    rms = np.concatenate([np.full(n // 2, rms[0]), rms, np.full(len(x) - len(rms) - n // 2, rms[-1])])[: len(x)]
    return rms, rms  # placeholder (peak unused)


def compress(x: np.ndarray) -> np.ndarray:
    """Gentle RMS compressor with a smoothed gain envelope (attack 6 ms, release 140 ms)."""
    rms, _ = moving_stats(x, 0.012)
    env_db = 20.0 * np.log10(np.maximum(rms, 1e-7))
    over = np.maximum(0.0, env_db - COMP_THRESHOLD_DB)
    gain_db = -over * (1.0 - 1.0 / COMP_RATIO)
    # smooth the gain reduction (fast attack, slow release) — simple asymmetric one-pole
    a_att = np.exp(-1.0 / (0.006 * SR))
    a_rel = np.exp(-1.0 / (0.14 * SR))
    g = np.empty_like(gain_db)
    cur = gain_db[0]
    for i, target in enumerate(gain_db):
        a = a_att if target < cur else a_rel
        cur = a * cur + (1.0 - a) * target
        g[i] = cur
    return x * (10.0 ** (g / 20.0))


def finisher(x: np.ndarray, target_rms_db: float) -> np.ndarray:
    """RMS-normalise, then soft-limit the peaks to PEAK_CEILING (tanh knee above 0.82)."""
    rms = float(np.sqrt((x * x).mean()))
    if rms < 1e-7:
        return x
    x = x * (10.0 ** (target_rms_db / 20.0) / rms)
    knee = 0.82
    span = PEAK_CEILING - knee
    ax = np.abs(x)
    over = ax > knee
    y = np.where(over, np.sign(x) * (knee + span * np.tanh((ax - knee) / span)), x)
    # one final headroom trim if anything still pokes past the ceiling
    peak = float(np.abs(y).max())
    if peak > PEAK_CEILING:
        y *= PEAK_CEILING / peak
    return y


def process_one(src: np.ndarray, prof: dict, typ: str, tmp: Path, out_dir: Path) -> dict:
    take_name = prof[typ]
    t0, t1 = TAKES[take_name]
    trim = prof.get(f"{typ}_trim")
    if trim:
        # trim is (start, end) in seconds relative to the take's base start
        t0, t1 = t0 + trim[0], t0 + trim[1]
    # small pre-roll / tail so the consonant attack and decay are not cut off
    pre, tail = 0.025, 0.07
    a = max(0, int((t0 - pre) * SR))
    b = min(len(src), int((t1 + tail) * SR))
    dur = (b - a) / SR
    fade_in = min(0.02, dur * 0.15)
    fade_out = min(0.42 if typ == "dying" else 0.11, dur * 0.3)
    raw = tmp / f"raw_{prof['id']}_{typ}.wav"
    shaped = tmp / f"shaped_{prof['id']}_{typ}.wav"
    write_wav(raw, src[a:b])
    # EQ + per-professor pitch (rubberband keeps the duration) + fades
    af = (
        "highpass=f=95,"
        "equalizer=f=260:t=q:w=1.1:g=1.5,"
        "equalizer=f=3200:t=q:w=1.1:g=3.5,"
        "lowpass=f=11500,"
        f"rubberband=pitch={prof['pitch']}:tempo=1,"
        f"afade=t=in:st=0:d={fade_in:.3f},"
        f"afade=t=out:st={dur - fade_out:.3f}:d={fade_out:.3f}"
    )
    run(["ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", af, "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", str(shaped)])
    x = read_wav(shaped)
    x = x - x.mean()
    x = compress(x)
    x = finisher(x, TARGET_RMS_DB[typ])
    # micro fade to guarantee zero at the edges
    edge = int(0.004 * SR)
    x[:edge] *= np.linspace(0, 1, edge)
    x[-edge:] *= np.linspace(1, 0, edge)
    final_wav = tmp / f"final_{prof['id']}_{typ}.wav"
    write_wav(final_wav, x)
    clip_id = f"rec_{prof['id']}_{typ}"
    out_path = out_dir / f"{clip_id}.mp3"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(final_wav), "-ac", "1", "-ar", str(SR), "-c:a", "libmp3lame", "-b:a", MP3_BITRATE, "-id3v2_version", "0", str(out_path)])
    peak = float(np.abs(x).max())
    rms = float(np.sqrt((x * x).mean()))
    return {
        "id": clip_id,
        "prof": prof["id"],
        "type": typ,
        "take": take_name,
        "src": [round(t0, 2), round(t1, 2)],
        "pitch": prof["pitch"],
        "dur": round(len(x) / SR, 2),
        "peak_db": round(20 * np.log10(max(peak, 1e-9)), 1),
        "rms_db": round(20 * np.log10(max(rms, 1e-9)), 1),
        "bytes": out_path.stat().st_size,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Cut, pitch, shape and encode the recorded professor screams.")
    ap.add_argument("--source", type=Path, required=True, help="the scream recording (.m4a / .wav / anything ffmpeg reads)")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT, help="output directory (default: public/voices)")
    ap.add_argument("--only", default="", help="only one professor id (halden/osei/park/lindqvist) or one type (shriek/scream/dying)")
    ap.add_argument("--list", action="store_true", help="list what would be generated, then exit")
    ap.add_argument("--json", type=Path, default=None, help="also write a report JSON here")
    args = ap.parse_args()

    if shutil.which("ffmpeg") is None:
        print("ffmpeg is required on PATH.", file=sys.stderr)
        return 2
    if not args.source.exists():
        print(f"source recording not found: {args.source}", file=sys.stderr)
        return 2

    plan: list[tuple[dict, str]] = []
    for prof in PROFESSORS:
        for typ in TYPES:
            if args.only and args.only not in (prof["id"], typ):
                continue
            plan.append((prof, typ))
    if not plan:
        print(f"nothing matches --only {args.only!r} (professors: halden, osei, park, lindqvist; types: shriek, scream, dying)", file=sys.stderr)
        return 2

    if args.list:
        for prof, typ in plan:
            take = prof[typ]
            a, b = TAKES[take]
            print(f"rec_{prof['id']}_{typ:6s} <- take {take:8s} ({a:4.2f}-{b:4.2f}s)  pitch x{prof['pitch']:.2f}")
        print(f"\n{len(plan)} clips")
        return 0

    try:
        import numpy  # noqa: F401
    except ImportError:
        print("numpy is required (pip install numpy).", file=sys.stderr)
        return 2

    print(f"decoding {args.source.name} ...")
    src = decode_source(args.source)
    print(f"source: {len(src) / SR:.2f}s, peak {np.abs(src).max():.2f}, rms {20 * np.log10(np.sqrt((src ** 2).mean())):.1f} dB")
    args.out.mkdir(parents=True, exist_ok=True)
    results = []
    with tempfile.TemporaryDirectory(prefix="screams-") as td:
        tmp = Path(td)
        for prof, typ in plan:
            r = process_one(src, prof, typ, tmp, args.out)
            results.append(r)
            print(
                f"  + {r['id']}.mp3  {r['dur']:.2f}s  pitch x{r['pitch']:.2f}  "
                f"peak {r['peak_db']:+.1f} dB  rms {r['rms_db']:+.1f} dB  {r['bytes'] // 1024 or 1} KB"
            )

    total = len(results)
    dur_total = sum(r["dur"] for r in results)
    size_total = sum(r["bytes"] for r in results)
    print(f"\nrecorded screams: {total} clips, {dur_total:.1f}s total, {size_total / 1024:.0f} KB in {args.out.relative_to(ROOT) if args.out.is_relative_to(ROOT) else args.out}")
    print("targets: peak ~ -0.3 dBFS, rms " + ", ".join(f"{t} {TARGET_RMS_DB[t]:+.1f} dB" for t in TYPES) + f", {SR // 1000} kHz mono MP3 {MP3_BITRATE}")
    if args.json:
        args.json.write_text(json.dumps({"source": str(args.source), "clips": results}, indent=2) + "\n", encoding="utf-8")
        print(f"report: {args.json}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
