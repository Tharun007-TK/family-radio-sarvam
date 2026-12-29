"""Run only the script step (no voices) on the public sample note, a few times per language.
Not used by the app.   uv run python -m app.script_check 3

Saves each script to data/voice-test/script-check/, so every host line can be compared with the note.
Stops before going over BUDGET rupees.
"""

import json
import sys

from app import config
from app.sarvam import SarvamClient
from app.script import ScriptError, NoteForScript, write_script

OUT = config.API_DIR.parent / "data" / "voice-test" / "script-check"
SAMPLE = config.API_DIR.parent / "web" / "public" / "sample" / "sample.json"
LANGUAGES = ["ta-IN", "en-IN", "hi-IN", "te-IN", "kn-IN", "ml-IN"]
BUDGET = 0.45


def sample_note() -> NoteForScript:
    show = json.loads(SAMPLE.read_text(encoding="utf-8"))["shows"][0]
    note = next(p for p in show["parts"] if p["kind"] == "note")
    return NoteForScript(note["name"], note["text"])


def main(runs: int) -> None:
    client, note = SarvamClient(), sample_note()
    OUT.mkdir(parents=True, exist_ok=True)
    for run in range(1, runs + 1):
        for lang in LANGUAGES:
            if client.total_cost > BUDGET:
                print(f"Stopped at Rs {client.total_cost:.3f} to stay under the budget.")
                return
            before = client.total_cost
            try:
                script = write_script(client, [note], lang).to_dict()
            except ScriptError as e:
                script = {"failed": str(e)}
            (OUT / f"{lang}-{run}.json").write_text(json.dumps(script, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"{lang} run {run}: {'failed' if 'failed' in script else 'ok'}, Rs {client.total_cost - before:.3f}")
    print(f"Total: Rs {client.total_cost:.3f}")


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 3)
