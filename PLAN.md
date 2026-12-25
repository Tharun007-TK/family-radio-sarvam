# Family Radio build plan

Building ends at **12 AM IST on 30 December**, so 29 December is the last working day.
Personal target: submit by **8 PM on 29 December**.

## What must work
1. Create a family and share an invite link on WhatsApp.
2. Join from a phone and record a voice note.
3. Play the family show in Tamil or English, with real voices inside.
4. See who to call and why, and call them in one tap.
5. A judge can hear a sample show on the home page without signing up.

Everything else is optional. If a day runs late, cut from the bottom of that day's list.

## Credit budget (1,000)
| Use | Credits |
|---|---|
| Building and testing | 300 |
| Real family use | 200 |
| Optional features | 100 |
| Kept for judges after the deadline | 400 |

---

## Phase 1: Foundation (25 December)

Goal: one voice file in, one finished episode out, from the command line.

Prompt for Claude Code:

> Read CLAUDE.md and PLAN.md. Do Phase 1 only. Create the `api/` project with uv and FastAPI.
> Build the pipeline as small modules: audio conversion, transcription, script writing, voice and
> joining. Add a command that takes a list of names and audio files plus a language and saves an MP3
> episode. Add tests with a fake Sarvam client, covering broken JSON, a missing intro, unreadable audio
> and a recording that is too long. Add `.gitignore`, `.env.example`, `GET /health` and a README with
> setup steps. Show me the plan first.

Done when:
- [ ] Tests pass without using credits
- [ ] One real Tamil note makes a Tamil and an English episode
- [ ] `git status` shows no `.env` or audio files
- [ ] The public GitHub repo has its first commit

## Phase 2: Backend (26 December)

Goal: the full API running online.

Prompt:

> Do Phase 2. Add the Supabase tables as a SQL migration, private audio storage, and the endpoints in
> CLAUDE.md. Create episodes in the background and save their status so the app can poll. If the server
> restarts, mark unfinished episodes as failed so they can be retried. Add the credit limits, the cost log
> and family ownership checks. Test that one family can never read another family's notes, episodes or
> audio. Then add a Dockerfile and give me exact steps to deploy on Render.

Done when:
- [ ] The online API can create a family, accept a note and return an episode
- [ ] The cross-family tests pass
- [ ] Asking for the same episode twice costs nothing the second time

## Phase 3: Working app (27 December)

Goal: a real family can use it on their phones.

Prompt:

> Do Phase 3. Create `web/` with these screens: Home, Create family, Join from invite link, Family
> (today's notes and a large Record button), and Show (player, script, call suggestion). Handle microphone
> permission being refused, recording on iPhone and Android, a slow server start and a lost connection
> without losing the recording. Keep styling simple but use the design colours and fonts. Give me exact
> steps to deploy on Vercel, then a checklist to test on a real iPhone and Android phone.

Also in Phase 3:
- One show is shared by everyone who listens in the same language. If the suggested person is the one
  listening, do not show them the Call screen.

Done when:
- [ ] Two real phones join the same family and record
- [ ] Both can play the show
- [ ] "Call now" opens the phone dialler
- [ ] Three family members have tried it, and their problems are written down

## Phase 4: Premium design (28 December)

Goal: it looks and feels like a product.

First fix the biggest problems the family found. Then:

> Do Phase 4. Read the Design section again. Before coding, describe the visual idea for each screen and
> point out anything that looks like a generic template. Then build the tuning dial, the recording state,
> the player that shows whose voice is playing, and the home page with a sample show that plays without
> the API. Check every screen at 360, 768 and 1280 pixels using screenshots. Test with the keyboard and
> with reduced motion. List what you would still improve.

Also in Phase 4:
- Shows are made on demand, when someone taps Listen. Change the website's "Every evening, they become one
  small radio show" (and any other "every evening" wording) to match.

Optional, only if the above is finished by evening, in this order:
1. **Read along:** translate each note into the listener's language and show it while the real voice plays.
2. **Host in your own voice:** Sarvam voice cloning, with the consent rules in CLAUDE.md.
3. **Paati's letter:** photograph a handwritten letter or recipe; Sarvam Vision reads it into the show.

Done when:
- [ ] A first-time user can record a note without help
- [ ] The sample show plays on the home page while the API is asleep
- [ ] Paati, or someone her age, can use it

## Phase 5: Finish and submit (29 December)

- **Morning:** bug fixes only. No new features after 12 noon.
- **Afternoon:** record the video, finish the README and take screenshots.
- **By 8 PM:** submit, then open every submitted link in a private window.

Prompt:

> Do Phase 5. Review the whole project as a strict hackathon judge and security reviewer. Look for exposed
> secrets, access between families, crashes, confusing screens and wasted credits. List problems by
> importance and fix only the serious ones after I agree. Then finish the README: the problem, a
> screenshot, live link, video, how it works, which Sarvam product does what and why, setup, privacy, what
> was built before 25 December, and known limits. Do not claim anything the app does not do.

Done when:
- [ ] The live link works from a phone on mobile data
- [ ] The full flow works with a brand-new family
- [ ] At least 400 credits remain
- [ ] The submission is confirmed

## 90-second video
| Time | Show |
|---|---|
| 0-10 s | The problem: "My Paati speaks Tamil. My cousin thinks in English. We miss each other's days." |
| 10-25 s | Paati taps one button and speaks |
| 25-50 s | The Tamil show plays, then the dial turns and the same show plays in English |
| 50-65 s | The call suggestion, then a real call |
| 65-80 s | How Saaras, Sarvam-105B and Bulbul work together |
| 80-90 s | A real family reaction, then the link |

Get permission from everyone who is seen or heard.

## Every evening
1. Commit and push working code.
2. Check the credit balance.
3. Post on LinkedIn and Discord.
4. Send the leaderboard update form and add the post link.
