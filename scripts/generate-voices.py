#!/usr/bin/env python3
"""Generate the voice clips (professors, researchers, jungle-camp humans) from src/game/voice-lines.json.

The game ships pre-rendered neural-TTS mp3s under public/voices/ so the
professors actually speak their lines (no browser voice needed, works offline).
Captions and clip ids are derived from the same JSON the game imports.

Requirements:
    Python 3.9+
    pip install edge-tts          (Microsoft Edge neural voices, free; needs internet)
    A network connection while generating. The generated clips are committed,
    so players never need this script.

Usage (from the repo root, or anywhere):
    python scripts/generate-voices.py             # generate missing clips
    python scripts/generate-voices.py --force     # regenerate everything
    python scripts/generate-voices.py --only halden   # just one speaker/clip prefix
    python scripts/generate-voices.py --list      # show what would be generated

Editing a line:
    1. change its `text` (caption) and/or `say` (spoken words) in src/game/voice-lines.json
    2. run `python scripts/generate-voices.py --force` (or --only <clip id prefix>)
    3. refresh the game; captions and audio both come from the JSON.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_JSON = ROOT / "src" / "game" / "voice-lines.json"
DEFAULT_OUT = ROOT / "public" / "voices"

# How each line kind bends the speaker's base voice settings.
# (percentage points added to rate, hertz added to pitch, percentage points added to volume)
KIND_BEND = {
    "murmur": {"rate": 0, "pitch": 0, "volume": 0},
    "yell": {"rate": 16, "pitch": 5, "volume": 18},
    "scream": {"rate": 28, "pitch": 10, "volume": 28},
    "caught": {"rate": 22, "pitch": 9, "volume": 26},
    "eaten": {"rate": 34, "pitch": 13, "volume": 36},
    "lab": {"rate": 2, "pitch": 0, "volume": 0},
    "panic": {"rate": 14, "pitch": 4, "volume": 16},
    "death": {"rate": 32, "pitch": 11, "volume": 36},
    # jungle-camp humans (idle = calm chatter, alert = startle / discovery, hype = streaming / firing)
    "idle": {"rate": 0, "pitch": 0, "volume": 0},
    "alert": {"rate": 10, "pitch": 5, "volume": 12},
    "hype": {"rate": 18, "pitch": 7, "volume": 18},
}


def parse_pct(value: str | None, default: float = 0.0) -> float:
    if not value:
        return default
    return float(str(value).strip().replace("%", ""))


def parse_hz(value: str | None, default: float = 0.0) -> float:
    if not value:
        return default
    return float(str(value).strip().lower().replace("hz", ""))


def fmt_pct(value: float) -> str:
    v = max(-50.0, min(80.0, value))
    return f"{'+' if v >= 0 else ''}{round(v)}%"


def fmt_hz(value: float) -> str:
    v = max(-80.0, min(80.0, value))
    return f"{'+' if v >= 0 else ''}{round(v)}Hz"


def combine(base_rate: str | None, base_pitch: str | None, base_volume: str | None, kind: str) -> tuple[str, str, str]:
    bend = KIND_BEND[kind]
    return (
        fmt_pct(parse_pct(base_rate) + bend["rate"]),
        fmt_hz(parse_hz(base_pitch) + bend["pitch"]),
        fmt_pct(parse_pct(base_volume) + bend["volume"]),
    )


def spoken(line: dict) -> str:
    text = str(line.get("say") or line.get("text") or "").strip()
    return text


def build_clips(data: dict) -> list[dict]:
    """Flatten the JSON into the exact list of clips the game asks for."""
    clips: list[dict] = []

    for prof in data.get("professors", []):
        pid = prof["id"]
        base = (prof.get("rate"), prof.get("pitch"), prof.get("volume"))
        voice = prof["voice"]
        for i, line in enumerate(prof.get("murmurs", []), start=1):
            rate, pitch, volume = combine(*base, "murmur")
            clips.append({"id": f"{pid}_murmur_{i}", "text": spoken(line), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})
        for i, line in enumerate(prof.get("yells", []), start=1):
            rate, pitch, volume = combine(*base, "yell")
            clips.append({"id": f"{pid}_yell_{i}", "text": spoken(line), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})
        rate, pitch, volume = combine(*base, "scream")
        clips.append({"id": f"{pid}_scream", "text": spoken(prof.get("scream", {})), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})
        rate, pitch, volume = combine(*base, "caught")
        clips.append({"id": f"{pid}_caught", "text": spoken(prof.get("caught", {})), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})
        rate, pitch, volume = combine(*base, "eaten")
        clips.append({"id": f"{pid}_eaten", "text": spoken(prof.get("eaten", {})), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})

    researchers = data.get("researchers", [])
    for speaker in researchers:
        slot = speaker["slot"]
        base = (speaker.get("rate"), speaker.get("pitch"), speaker.get("volume"))
        voice = speaker["voice"]
        for i, line in enumerate(data.get("labLines", []), start=1):
            rate, pitch, volume = combine(*base, "lab")
            clips.append({"id": f"lab_{i}_{slot}", "text": spoken(line), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})
        for i, line in enumerate(data.get("panicLines", []), start=1):
            rate, pitch, volume = combine(*base, "panic")
            clips.append({"id": f"panic_{i}_{slot}", "text": spoken(line), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})
        for i, line in enumerate(data.get("researcherDeaths", []), start=1):
            rate, pitch, volume = combine(*base, "death")
            clips.append({"id": f"die_{i}_{slot}", "text": spoken(line), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})

    # Jungle-camp humans: vlogger / camper / adventurer × idle / alert / hype / caught
    for human in data.get("humans", []):
        hid = human["id"]
        base = (human.get("rate"), human.get("pitch"), human.get("volume"))
        voice = human["voice"]
        for group, bend in (("idle", "idle"), ("alert", "alert"), ("hype", "hype"), ("caught", "caught")):
            for i, line in enumerate(human.get(group, []), start=1):
                rate, pitch, volume = combine(*base, bend)
                clips.append({"id": f"{hid}_{group}_{i}", "text": spoken(line), "voice": voice, "rate": rate, "pitch": pitch, "volume": volume})

    return clips


def validate(clips: list[dict]) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    for clip in clips:
        cid = clip["id"]
        if cid in seen:
            problems.append(f"duplicate clip id: {cid}")
        seen.add(cid)
        if not clip["text"]:
            problems.append(f"{cid}: empty text")
        if not clip["voice"].startswith("en-"):
            problems.append(f"{cid}: voice {clip['voice']!r} does not look like an English Edge voice")
    return problems


async def synth_one(clip: dict, out_dir: Path, force: bool, sem: asyncio.Semaphore, retries: int = 4) -> tuple[str, str, int]:
    """Returns (status, id, bytes). status in written|skipped|failed."""
    import edge_tts  # imported lazily so --list works without the package

    path = out_dir / f"{clip['id']}.mp3"
    if path.exists() and path.stat().st_size > 800 and not force:
        return "skipped", clip["id"], path.stat().st_size
    last_err: Exception | None = None
    async with sem:
        for attempt in range(1, retries + 1):
            try:
                comm = edge_tts.Communicate(
                    clip["text"],
                    clip["voice"],
                    rate=clip["rate"],
                    pitch=clip["pitch"],
                    volume=clip["volume"],
                )
                tmp = path.with_suffix(".mp3.part")
                await comm.save(str(tmp))
                if tmp.stat().st_size < 800:
                    raise RuntimeError("clip too small — synthesis probably failed")
                tmp.replace(path)
                return "written", clip["id"], path.stat().st_size
            except Exception as exc:  # noqa: BLE001 — network/voice errors are all retryable here
                last_err = exc
                if attempt < retries:
                    await asyncio.sleep(0.8 * attempt)
        print(f"  ! {clip['id']}: {last_err}", file=sys.stderr)
        return "failed", clip["id"], 0


async def run(clips: list[dict], out_dir: Path, force: bool, concurrency: int) -> int:
    import edge_tts  # noqa: F401 — fail early with a friendly message in main()

    out_dir.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(max(1, concurrency))
    written = skipped = failed = 0
    total_bytes = 0
    t0 = time.time()
    results = await asyncio.gather(*(synth_one(c, out_dir, force, sem) for c in clips))
    for status, cid, size in results:
        if status == "written":
            written += 1
            total_bytes += size
            print(f"  + {cid}.mp3  ({size // 1024} KB)  [{next(c['voice'] for c in clips if c['id'] == cid)}]")
        elif status == "skipped":
            skipped += 1
            total_bytes += size
        else:
            failed += 1
    print(
        f"\nvoices: {written} written, {skipped} skipped (up to date), {failed} failed — "
        f"{total_bytes / 1024:.0f} KB total in {out_dir.relative_to(ROOT) if out_dir.is_relative_to(ROOT) else out_dir} "
        f"({time.time() - t0:.1f}s)"
    )
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate the professors' TTS voice clips from voice-lines.json")
    parser.add_argument("--json", type=Path, default=DEFAULT_JSON, help="path to voice-lines.json")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="output directory (default: public/voices)")
    parser.add_argument("--force", action="store_true", help="regenerate clips that already exist")
    parser.add_argument("--only", default="", help="only clips whose id starts with this prefix (e.g. halden, lab_3_, panic_)")
    parser.add_argument("--concurrency", type=int, default=4, help="parallel synthesis requests (default 4)")
    parser.add_argument("--list", action="store_true", help="list the clips that would be generated, then exit")
    args = parser.parse_args()

    data = json.loads(args.json.read_text(encoding="utf-8"))
    clips = build_clips(data)
    if args.only:
        clips = [c for c in clips if c["id"].startswith(args.only)]
    problems = validate(clips)
    if problems:
        print("voice-lines.json has problems:", file=sys.stderr)
        for p in problems:
            print("  -", p, file=sys.stderr)
        return 2
    if not clips:
        print("no clips matched.", file=sys.stderr)
        return 2

    if args.list:
        for c in clips:
            print(f"{c['id']:22s} {c['voice']:34s} rate {c['rate']:>4s} pitch {c['pitch']:>5s}  | {c['text']}")
        print(f"\n{len(clips)} clips")
        return 0

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        print(
            "edge-tts is not installed.\n"
            "  pip install edge-tts\n"
            "then run this script again. (The generated clips are committed, so you only need\n"
            "this when you change the lines in src/game/voice-lines.json.)",
            file=sys.stderr,
        )
        return 2

    return asyncio.run(run(clips, args.out, args.force, args.concurrency))


if __name__ == "__main__":
    sys.exit(main())
