#!/usr/bin/env python3
"""
Transcribe all 10 raw/*.wav files with whisper-cli using an external ggml-medium.bin
(without copying the 1.5 GB model), align recognized words to breathforge_phrase_list.md,
refine cut boundaries to nearest real silence, and optionally re-slice public/assets/voice/.

Usage:
  python3 scripts/reslice_with_whisper.py            # dry-run report only
  python3 scripts/reslice_with_whisper.py --apply    # write re-sliced WAVs to public/assets/voice/
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PHRASE_MD = ROOT / "breathforge_phrase_list.md"
RAW_DIR = ROOT / "raw"
OUT_ROOT = ROOT / "public" / "assets"
DEFAULT_MODEL = Path("/Users/killzoid/Documents/gemini/2/models/ggml-medium.bin")
CACHE_DIR = Path(tempfile.gettempdir()) / "breathforge_whisper_cache"

BATCHES = [
    ("intro.wav", 0, 11),
    ("safety.wav", 11, 15),
    ("anchors.wav", 15, 23),
    ("cues_01.wav", 23, 40),
    ("cues_02.wav", 40, 57),
    ("counts.wav", 57, 82),
    ("transitions.wav", 82, 93),
    ("retention_01.wav", 93, 105),
    ("retention_02.wav", 105, 117),
    ("outro.wav", 117, 145),
]

NUM_WORDS = {
    "0": "zero",
    "1": "one",
    "2": "two",
    "3": "three",
    "4": "four",
    "5": "five",
    "6": "six",
    "7": "seven",
    "8": "eight",
    "9": "nine",
    "10": "ten",
    "15": "fifteen",
    "30": "thirty",
    "practise": "practice",
    "let's": "let us",
}


def norm_word(w: str) -> str:
    w = w.lower().strip()
    w = w.replace("’", "'")
    w = re.sub(r"[^a-z0-9']", "", w)
    return NUM_WORDS.get(w, w)


def tokenize_text(text: str) -> list[str]:
    t = text.lower().replace("’", "'").replace("let's", "let us")
    raw = re.findall(r"[a-z0-9']+", t)
    return [norm_word(x) for x in raw if norm_word(x)]


def load_phrase_rows() -> list[tuple[str, str]]:
    text = PHRASE_MD.read_text(encoding="utf-8")
    return re.findall(r"\|\s*`(voice/[^`]+\.wav)`\s*\|\s*([^|]+?)\s*\|", text)


def get_duration(wav_path: Path) -> float:
    proc = subprocess.run(
        ["ffmpeg", "-i", str(wav_path), "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", proc.stderr)
    if not m:
        return 0.0
    h, mn, s = map(float, m.groups())
    return h * 3600 + mn * 60 + s


def detect_silences(wav_path: Path, noise_db: str = "-38dB", min_dur: float = 0.25) -> list[tuple[float, float]]:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-i",
            str(wav_path),
            "-af",
            f"silencedetect=noise={noise_db}:d={min_dur}",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
    )
    log = proc.stderr
    starts = [float(x) for x in re.findall(r"silence_start:\s*([0-9.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end:\s*([0-9.]+)", log)]
    out: list[tuple[float, float]] = []
    for i, st in enumerate(starts):
        en = ends[i] if i < len(ends) else st + 1.0
        out.append((st, en))
    return out


def ensure_transcription(raw_wav: Path, model_path: Path, force: bool = False) -> list[dict]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    stem = raw_wav.stem
    json_path = CACHE_DIR / f"{stem}.json"
    wav16 = CACHE_DIR / f"{stem}_16k.wav"

    if json_path.exists() and not force:
        data = json.loads(json_path.read_text(encoding="utf-8"))
        return extract_words(data)

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_wav),
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            str(wav16),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    subprocess.run(
        [
            "whisper-cli",
            "-m",
            str(model_path),
            "-f",
            str(wav16),
            "-l",
            "en",
            "-ml",
            "1",
            "-sow",
            "-ojf",
            "-of",
            str(CACHE_DIR / stem),
            "-np",
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    data = json.loads(json_path.read_text(encoding="utf-8"))
    return extract_words(data)


def extract_words(whisper_json: dict) -> list[dict]:
    words: list[dict] = []
    for seg in whisper_json.get("transcription", []):
        txt = (seg.get("text") or "").strip()
        if not txt or txt.startswith("[") or txt.startswith("("):
            continue
        offsets = seg.get("offsets", {})
        t0 = float(offsets.get("from", 0)) / 1000.0
        t1 = float(offsets.get("to", t0 * 1000)) / 1000.0
        for tok in tokenize_text(txt):
            words.append({"word": tok, "raw": txt, "start": t0, "end": t1})
    return words


def align_batch_words(
    batch: list[tuple[str, str]],
    words: list[dict],
) -> list[tuple[str, str, int | None, int | None, float]]:
    """
    Align concatenated expected phrase tokens against recognized Whisper word tokens
    using SequenceMatcher, then map each phrase to (start_idx, end_idx, match_ratio).
    """
    exp_tokens: list[str] = []
    phrase_spans: list[tuple[int, int]] = []
    for _, text in batch:
        toks = tokenize_text(text)
        start = len(exp_tokens)
        exp_tokens.extend(toks)
        phrase_spans.append((start, len(exp_tokens)))

    rec_tokens = [w["word"] for w in words]
    sm = difflib.SequenceMatcher(None, exp_tokens, rec_tokens, autojunk=False)
    exp_to_rec: dict[int, int] = {}
    for block in sm.get_matching_blocks():
        for k in range(block.size):
            exp_to_rec[block.a + k] = block.b + k

    results = []
    for (rel_path, phrase_text), (p_start, p_end) in zip(batch, phrase_spans):
        matched_rec = [exp_to_rec[i] for i in range(p_start, p_end) if i in exp_to_rec]
        n_exp = max(1, p_end - p_start)
        ratio = len(matched_rec) / n_exp
        if matched_rec:
            results.append((rel_path, phrase_text, min(matched_rec), max(matched_rec), ratio))
        else:
            results.append((rel_path, phrase_text, None, None, 0.0))
    return results


def refine_boundary_cut(
    t_prev_end: float,
    t_next_start: float,
    silences: list[tuple[float, float]],
) -> float:
    """Pick the midpoint of the best silence gap between two consecutive phrases."""
    lo = t_prev_end - 0.15
    hi = t_next_start + 0.15
    best_mid = (t_prev_end + t_next_start) / 2.0
    best_len = 0.0
    for s_start, s_end in silences:
        ov_start = max(lo, s_start)
        ov_end = min(hi, s_end)
        ov_len = ov_end - ov_start
        if ov_len > best_len:
            best_len = ov_len
            best_mid = (s_start + s_end) / 2.0
    return best_mid


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    parser.add_argument("--apply", action="store_true", help="Write re-sliced WAVs to public/assets/voice/")
    parser.add_argument("--force", action="store_true", help="Ignore cached Whisper JSON")
    parser.add_argument("--only", type=str, default="", help="Process only one raw wav stem, e.g. intro")
    args = parser.parse_args()

    if not args.model.exists():
        raise SystemExit(f"Model not found: {args.model}")

    rows = load_phrase_rows()
    total_phrases = 0
    total_warn = 0
    total_written = 0

    for filename, s_idx, e_idx in BATCHES:
        raw_wav = RAW_DIR / filename
        if args.only and raw_wav.stem != args.only:
            continue
        batch = rows[s_idx:e_idx]
        total_dur = get_duration(raw_wav)
        silences = detect_silences(raw_wav)
        words = ensure_transcription(raw_wav, args.model, force=args.force)
        aligned = align_batch_words(batch, words)

        # Build refined non-overlapping cuts between consecutive phrases
        cuts: list[tuple[float, float]] = []
        n = len(aligned)
        for i in range(n):
            _, _, r_start, r_end, _ = aligned[i]
            if r_start is None or r_end is None:
                cuts.append((0.0, 0.0))
                continue
            w_start = words[r_start]["start"]
            w_end = words[r_end]["end"]

            # Left edge
            if i == 0:
                left = max(0.0, w_start - 0.12)
                for s_st, s_en in silences:
                    if s_st <= 0.05 and s_en <= w_start + 0.1:
                        left = max(0.0, s_en - 0.08)
            else:
                prev_end_idx = aligned[i - 1][3]
                if prev_end_idx is not None:
                    left = refine_boundary_cut(words[prev_end_idx]["end"], w_start, silences)
                else:
                    left = max(0.0, w_start - 0.12)

            # Right edge
            if i == n - 1:
                right = min(total_dur, w_end + 0.18)
                for s_st, s_en in silences:
                    if s_st >= w_end - 0.1 and s_en >= total_dur - 0.1:
                        right = min(total_dur, s_st + 0.10)
            else:
                next_start_idx = aligned[i + 1][2]
                if next_start_idx is not None:
                    right = refine_boundary_cut(w_end, words[next_start_idx]["start"], silences)
                else:
                    right = min(total_dur, w_end + 0.14)

            cuts.append((max(0.0, left), min(total_dur, max(left + 0.05, right))))

        print(f"\n=== {filename} ({len(batch)} phrases, {len(words)} words recognized, {total_dur:.2f}s) ===")
        for (rel_path, phrase_text, r_start, r_end, ratio), (t0, t1) in zip(aligned, cuts):
            total_phrases += 1
            dur = t1 - t0
            status = "OK"
            if ratio < 0.7 or r_start is None:
                status = "CHECK"
                total_warn += 1
            heard = " ".join(w["word"] for w in words[r_start : r_end + 1]) if r_start is not None and r_end is not None else "<NOT FOUND>"
            print(f"  [{status:5s}] {ratio*100:5.1f}%  {t0:6.2f}s->{t1:6.2f}s ({dur:4.2f}s)  {rel_path}")
            if status != "OK":
                print(f"          expected: {phrase_text}")
                print(f"          heard:    {heard}")

            if args.apply and r_start is not None and ratio >= 0.4:
                target = OUT_ROOT / rel_path
                target.parent.mkdir(parents=True, exist_ok=True)
                subprocess.run(
                    [
                        "ffmpeg",
                        "-y",
                        "-i",
                        str(raw_wav),
                        "-ss",
                        f"{t0:.3f}",
                        "-to",
                        f"{t1:.3f}",
                        "-c:a",
                        "pcm_s16le",
                        str(target),
                    ],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
                total_written += 1

    print(f"\nSummary: {total_phrases} phrases checked, {total_warn} flagged CHECK, {total_written} written.")


if __name__ == "__main__":
    main()
