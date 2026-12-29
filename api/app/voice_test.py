"""A blind listening test for the host's voice (29 December). Not used by the app.

    uv run python -m app.voice_test lines              # one new host line per language (sarvam-105b)
    uv run python -m app.voice_test round1 --dry-run   # what it would make, and the cost
    uv run python -m app.voice_test round1             # makes the clips (real Sarvam)
    uv run python -m app.voice_test round2 ta-IN=C,D kn-IN=A,B te-IN=B,E   # the picks, at 0.8 and 0.95
    uv run python -m app.voice_test final [--dry-run]   # the shortlist, named by voice, at 0.8

Every voice in a language reads the same host line. Files are named A, B, C... in a shuffled order,
and the answers go to a separate file, so listeners are not influenced. Files go to data/voice-test/.
"""

import base64
import json
import random
import sys
from pathlib import Path

from app import audio, config

OUT = config.API_DIR.parent / "data" / "voice-test"

# The meaning every language's line must carry, written with the new script rules (SOUND_RULES).
MEANING = "Next up is Kavi! This morning Kavi made sambar all by themselves, and everyone ate it."
LINES_FILE = OUT / "lines.json"

# The old lines, from the live prompt (the line before Kavi's sambar note in each review show).
# Kept for comparison; round 1 uses the new lines in lines.json once they exist.
OLD_LINES = {
    "ta-IN": "இப்போ Kavi-கிட்ட இருந்து ஒரு voice note வந்திருக்கு. அவங்க இன்னைக்கு காலையில தனியா சாம்பார் வச்சதா சொல்லிருக்காங்க.",
    "kn-IN": "ಮೊದಲು Kavi ಅವರ voice note ಕೇಳೋಣ. ಅವರು ಇಂದು ಬೆಳಗ್ಗೆ ತಾವು ಒಬ್ಬರೇ sambar ಮಾಡಿದ್ದರ ಬಗ್ಗೆ ಹೇಳಿದ್ದಾರೆ.",
    "te-IN": "ముందుగా Kavi గారి వాయిస్ వినండి. వాళ్ళు ఈ రోజు ఉదయం ఒంటరిగా సాంబారు చేసి అందరికీ వడ్డించడం గురించి మాట్లాడారు.",
}
LINES = dict(OLD_LINES)
if LINES_FILE.exists():
    LINES.update({k: v["line"] for k, v in json.loads(LINES_FILE.read_text(encoding="utf-8")).items()})

FOLDERS = {"ta-IN": "tamil", "kn-IN": "kannada", "te-IN": "telugu",
           "hi-IN": "hindi", "ml-IN": "malayalam", "en-IN": "english"}

# The voices to compare (bulbul:v3), plus the live voice if it is not already in the list.
CANDIDATES = {
    "ta-IN": ["ratan", "rohan", "ishita", "ritu"],
    "kn-IN": ["shubh", "ratan", "neha", "ishita"],
    "te-IN": ["shubh", "ratan", "neha", "priya"],
}
MODEL = "bulbul:v3"
LIMIT_RUPEES = 6.0


# The shortlist (29 December, afternoon): two voices per language, named files, temperature 0.8.
FINAL = {
    "ta-IN": [("ishita", "bulbul:v3"), ("ritu", "bulbul:v3")],
    "te-IN": [("priya", "bulbul:v3"), ("neha", "bulbul:v3")],
    "kn-IN": [("neha", "bulbul:v3"), ("ishita", "bulbul:v3")],
    "hi-IN": [("priya", "bulbul:v3"), ("suhani", "bulbul:v3")],
    "ml-IN": [("pooja", "bulbul:v3"), ("shubh", "bulbul:v3")],
    "en-IN": [("neha_en_latenight", "bulbul:v4-flash"), ("ishita", "bulbul:v3")],
}
FINAL_LIMIT_RUPEES = 5.0


def make_final(dry: bool) -> None:
    folder = OUT / "final"
    plan = [(lang, speaker, model) for lang, voices in FINAL.items() for speaker, model in voices
            if not (folder / f"{FOLDERS[lang]}-{speaker}.wav").exists()]  # never remake a clip we have
    total = sum(len(LINES[lang]) / 1000 * config.PRICE_TTS_PER_1000_CHARS[model] for lang, _, model in plan)
    for lang, speaker, model in plan:
        print(f"  {FOLDERS[lang]:9} {speaker:18} {model:16} {len(LINES[lang])} chars")
    print(f"{len(plan)} clips, estimated Rs {total:.2f} (limit Rs {FINAL_LIMIT_RUPEES:.2f})")
    if total > FINAL_LIMIT_RUPEES:
        raise SystemExit("Over the limit: nothing was made.")
    if dry:
        return
    from sarvamai import SarvamAI

    client = SarvamAI(api_subscription_key=config.sarvam_api_key())
    folder.mkdir(parents=True, exist_ok=True)
    spent, report = 0.0, []
    for lang, speaker, model in plan:
        price = len(LINES[lang]) / 1000 * config.PRICE_TTS_PER_1000_CHARS[model]
        if spent + price > FINAL_LIMIT_RUPEES:
            print("Stopped before going over the limit."); break
        name = f"{FOLDERS[lang]}-{speaker}"
        try:
            response = client.text_to_speech.convert(
                text=LINES[lang], language_code=lang, model=model, speaker=speaker,
                speech_sample_rate=config.SAMPLE_RATE, pace=1.0, temperature=0.8)
        except Exception as e:  # a speaker the model refuses: report it, don't retry
            report.append(f"{name}: REFUSED ({type(e).__name__}: {str(e)[:160]})")
            print(report[-1]); continue
        spent += price
        raw = folder / f"{name}.raw.wav"
        raw.write_bytes(base64.b64decode(response.audios[0]))
        audio.to_wav(raw, folder / f"{name}.wav")
        raw.unlink()
        report.append(f"{name}: {model}, temperature 0.8, pace 1.0")
        print(f"{name}.wav made")
    for lang in FINAL:
        (folder / f"{FOLDERS[lang]}-line.txt").write_text(LINES[lang] + f"\n\nMeaning: {MEANING}\n", encoding="utf-8")
    with open(folder / "made.txt", "a", encoding="utf-8") as f:
        f.write("\n".join(report) + f"\nEstimated cost of this batch: Rs {spent:.2f}\n")
    print(f"Estimated cost: Rs {spent:.2f}")


def voices_for(language: str) -> list[str]:
    live = config.VOICES[language].speaker
    names = list(CANDIDATES[language])
    return names if live in names else names + [live]


def rupees(chars: int) -> float:
    return chars / 1000 * config.PRICE_TTS_PER_1000_CHARS[MODEL]


def plan_round1() -> list[tuple[str, str, float]]:
    return [(lang, speaker, 0.6) for lang in CANDIDATES for speaker in voices_for(lang)]


def plan_round2(picks: dict[str, list[str]]) -> list[tuple[str, str, float]]:
    return [(lang, speaker, t) for lang, speakers in picks.items() for speaker in speakers for t in (0.8, 0.95)]


def cost(plan) -> tuple[int, float]:
    chars = sum(len(LINES[lang]) for lang, _, _ in plan)
    return chars, rupees(chars)


def speak(client, text: str, language: str, speaker: str, temperature: float) -> bytes:
    response = client.text_to_speech.convert(
        text=text, language_code=language, model=MODEL, speaker=speaker,
        speech_sample_rate=config.SAMPLE_RATE, pace=1.0, temperature=temperature,
    )
    return base64.b64decode(response.audios[0])


def make(plan, round_name: str, seed: int) -> None:
    from sarvamai import SarvamAI

    client = SarvamAI(api_subscription_key=config.sarvam_api_key())
    answers, spent = [], 0.0
    for lang in dict.fromkeys(lang for lang, _, _ in plan):
        clips = [(s, t) for l, s, t in plan if l == lang]
        random.Random(f"{seed}-{lang}").shuffle(clips)  # the letters don't follow the list order
        folder = OUT / round_name / FOLDERS[lang]
        folder.mkdir(parents=True, exist_ok=True)
        for letter, (speaker, temperature) in zip("ABCDEFGHIJ", clips):
            raw = folder / f"{letter}.raw.wav"
            raw.write_bytes(speak(client, LINES[lang], lang, speaker, temperature))
            spent += rupees(len(LINES[lang]))
            # Same loudness as in the app, so a louder clip doesn't win by being louder.
            audio.to_wav(raw, folder / f"{letter}.wav")
            raw.unlink()
            live = " (live voice now)" if speaker == config.VOICES[lang].speaker and MODEL == config.VOICES[lang].model else ""
            answers.append(f"{FOLDERS[lang]}/{letter}.wav = {speaker}, {MODEL}, temperature {temperature}, pace 1.0{live}")
            print(f"{FOLDERS[lang]}/{letter}.wav made")
        (folder / "line.txt").write_text(LINES[lang] + "\n", encoding="utf-8")
    (OUT / f"answers-{round_name}.txt").write_text(
        "DON'T OPEN THIS until everyone has listened.\n\n" + "\n".join(answers) + f"\n\nEstimated cost: Rs {spent:.2f}\n",
        encoding="utf-8")
    print(f"Estimated cost: Rs {spent:.2f}")


def write_lines(only: list[str] | None = None) -> None:
    """One host intro per language with the new rules and the same meaning, about 100 characters."""
    from app.sarvam import SarvamClient
    from app.script import LANGUAGE_RULES, SHOW_SCRIPTS, SOUND_RULES, _wrong_script

    client = SarvamClient()
    schema = {"type": "object", "properties": {"line": {"type": "string"}}, "required": ["line"],
              "additionalProperties": False}
    lines = json.loads(LINES_FILE.read_text(encoding="utf-8")) if LINES_FILE.exists() else {}
    for lang in only or list(FOLDERS):
        name = config.LANGUAGE_NAMES[lang]
        system = (f"You are the host of a tiny radio show for one family. Write one host line in {name}, in "
                  f"{SHOW_SCRIPTS.get(lang, name + ' script')}, that introduces the next voice note. "
                  f"{LANGUAGE_RULES.get(lang, '')}\nWrite the name Kavi exactly like that, in English letters.\n\n"
                  f"{SOUND_RULES.format(lang=name)}\n\nThe line must mean: \"{MEANING}\" "
                  f"Add nothing else. Between 90 and 115 characters. Reply with JSON: {{\"line\": \"...\"}}.")
        for attempt in range(2):
            reply = client.chat([{"role": "system", "content": system}], schema, 300)
            try:
                line = json.loads(reply)["line"].strip()
            except (ValueError, KeyError, TypeError):
                continue
            if 80 <= len(line) <= 130 and not _wrong_script(line, lang) and "Kavi" in line:
                lines[lang] = {"line": line, "meaning": MEANING}
                print(f"{FOLDERS[lang]}: {len(line)} chars: {line}")
                break
        else:
            raise SystemExit(f"No usable {name} line after two tries: nothing saved.")
    OUT.mkdir(parents=True, exist_ok=True)
    LINES_FILE.write_text(json.dumps(lines, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Estimated cost: Rs {client.total_cost:.3f}")


def main(argv: list[str]) -> None:
    if argv and argv[0] == "lines":
        return write_lines(argv[1:] or None)
    if argv and argv[0] == "final":
        return make_final("--dry-run" in argv)
    if not argv or argv[0] not in ("round1", "round2"):
        raise SystemExit(__doc__)
    dry = "--dry-run" in argv
    if argv[0] == "round1":
        plan, seed = plan_round1(), 1
    else:
        picks = {}
        for arg in argv[1:]:
            if "=" in arg:
                lang, letters = arg.split("=", 1)
                answers = (OUT / "answers-round1.txt").read_text(encoding="utf-8")
                folder = FOLDERS[lang]
                picks[lang] = [next(line.split("= ")[1].split(",")[0] for line in answers.splitlines()
                                    if line.startswith(f"{folder}/{letter}.wav")) for letter in letters.split(",")]
        plan, seed = plan_round2(picks), 2
    chars, rs = cost(plan)
    for lang, speaker, t in plan:
        print(f"  {FOLDERS[lang]:8} {speaker:8} temperature {t}  {len(LINES[lang])} chars")
    print(f"{len(plan)} clips, {chars} characters, estimated Rs {rs:.2f} (limit Rs {LIMIT_RUPEES:.2f})")
    if rs > LIMIT_RUPEES:
        raise SystemExit("Over the limit: nothing was made.")
    if not dry:
        make(plan, argv[0], seed)


if __name__ == "__main__":
    main(sys.argv[1:])
