"""Make one episode in the background, saving its status as it goes:
queued -> writing -> recording -> ready, or failed with a kind error and the step it stopped at.

Every step saves the episode, and every save sets updated_at (a database trigger), so a show that
is still being made always looks recent. Only a show with no progress for STALE_MINUTES is treated
as abandoned by a restart.
"""

import logging
import tempfile
from pathlib import Path

from app.episode import PreparedNote, make_episode

log = logging.getLogger("family_radio.jobs")

FAILED_MESSAGE = "The show didn't come together. Everyone's notes are safe. Making the show again usually fixes it."
RESTART_MESSAGE = "The server restarted while making this show. Everyone's notes are safe. Please make it again."
STALE_MINUTES = 10  # a step takes well under a minute; 10 minutes without progress means nobody is making it

# The step names saved in failed_step, and the status the screen shows during each step.
STEPS = {"writing": ("script", "writing"), "recording": ("voice", "recording"), "joining": ("joining", "recording")}


def run_episode_job(store, sarvam_factory, episode_id: str) -> None:
    episode = store.get_episode(episode_id)
    if episode is None:  # deleted meanwhile, e.g. a note was removed
        return
    family_id = episode["family_id"]
    client = sarvam_factory(lambda kind, rupees: store.add_cost(family_id, kind, rupees))
    step = "prepare"  # loading the notes and their audio

    def on_stage(stage: str) -> None:
        nonlocal step
        step, status = STEPS[stage]
        store.update_episode(episode_id, {"status": status})  # also counts as progress

    try:
        members = {m["id"]: m for m in store.list_members(family_id)}
        notes = [store.get_note(note_id) for note_id in episode["note_ids"]]
        if any(note is None for note in notes):
            raise LookupError("A note in this show was deleted.")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            prepared = []
            for i, note in enumerate(notes, start=1):
                wav = tmp_dir / f"note_{i:02d}.wav"
                wav.write_bytes(store.download_audio(note["audio_path"]))
                prepared.append(PreparedNote(
                    name=members[note["member_id"]]["name"], wav_path=wav, seconds=note["duration"],
                    transcript=note["transcript"], spoken_language=note["spoken_language"],
                ))

            result = make_episode(
                client, prepared, episode["language"], tmp_dir / "out",
                on_stage=on_stage,
            )
            step = "upload"
            store.update_episode(episode_id, {"status": "recording"})
            audio_path = f"{family_id}/episodes/{episode_id}.mp3"
            store.upload_audio(audio_path, result.mp3_path.read_bytes(), "audio/mpeg")

        # Someone may have deleted a note (or everything of theirs) while the show was being made.
        # Then the show must not exist: take back the file just uploaded.
        if store.get_episode(episode_id) is None or any(store.get_note(n["id"]) is None for n in notes):
            store.remove_audio([audio_path])
            store.delete_episode(episode_id)
            log.info("Episode %s: a note was deleted while it was being made; removed it", episode_id)
            return

        call_note = notes[result.script.call_note_number - 1]
        # call_note_id: the note the call reason came from, so the Call screen can say when it was recorded.
        script = {**result.script.to_dict(), "call_member": result.call_member, "call_note_id": call_note["id"],
                  "timeline": result.timeline}
        store.update_episode(episode_id, {
            "status": "ready", "script": script, "audio_path": audio_path,
            "nudge_member_id": call_note["member_id"], "error": None, "failed_step": None,
        })
    except Exception:  # a broken script, Sarvam being down, a missing file...: never leave a show stuck
        log.exception("Episode %s failed at step %s", episode_id, step)
        store.update_episode(episode_id, {"status": "failed", "error": FAILED_MESSAGE, "failed_step": step})
