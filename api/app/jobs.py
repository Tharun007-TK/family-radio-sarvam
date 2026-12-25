"""Make one episode in the background, saving its status as it goes:
queued -> writing -> recording -> ready, or failed with a kind error.
"""

import logging
import tempfile
from pathlib import Path

from app.episode import PreparedNote, make_episode

log = logging.getLogger("family_radio.jobs")

FAILED_MESSAGE = "The show didn't come together. Everyone's notes are safe. Making the show again usually fixes it."
RESTART_MESSAGE = "The server restarted while making this show. Everyone's notes are safe. Please make it again."


def run_episode_job(store, sarvam_factory, episode_id: str) -> None:
    episode = store.get_episode(episode_id)
    if episode is None:  # deleted meanwhile, e.g. a note was removed
        return
    family_id = episode["family_id"]
    client = sarvam_factory(lambda kind, rupees: store.add_cost(family_id, kind, rupees))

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
                on_stage=lambda stage: store.update_episode(episode_id, {"status": stage}),
            )
            audio_path = f"{family_id}/episodes/{episode_id}.mp3"
            store.upload_audio(audio_path, result.mp3_path.read_bytes(), "audio/mpeg")

        call_note = notes[result.script.call_note_number - 1]
        script = {**result.script.to_dict(), "call_member": result.call_member, "timeline": result.timeline}
        store.update_episode(episode_id, {
            "status": "ready", "script": script, "audio_path": audio_path,
            "nudge_member_id": call_note["member_id"], "error": None,
        })
    except Exception:  # a broken script, Sarvam being down, a missing file...: never leave a show stuck
        log.exception("Episode %s failed", episode_id)
        store.update_episode(episode_id, {"status": "failed", "error": FAILED_MESSAGE})
