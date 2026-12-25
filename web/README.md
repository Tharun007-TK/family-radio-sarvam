# Family Radio: web app

The phone app for Family Radio. Next.js (App Router), TypeScript and Tailwind, with no other libraries.
It talks only to the Family Radio API in `../api`. It holds no keys: Sarvam and Supabase are only reached
through the API.

## Screens

| Address | What it does |
|---|---|
| `/` | Welcome: start a family, or join with an invite |
| `/create` | Create a family, then share the invite on WhatsApp |
| `/join/<code>` | Join from an invite link: name, language, optional phone number |
| `/join` | Type an invite code by hand |
| `/today` | Today's notes and the big Speak button (recording happens here) |
| `/show` | Making the show, the player, the host's lines and who to call |
| `/family` | Members, invite, listening language, delete my note |

The person's token is kept in this phone's browser storage (there are no passwords). The listening language
is also kept on the phone only.

## Hard cases it handles

- **Microphone refused:** a "We can't hear you yet" screen with steps and Try again.
- **iPhone and Android:** records with the browser's own recorder in whatever format the phone supports
  (mp4 on iPhone, webm on Android). The API converts both. Recording stops by itself at 29 seconds.
- **Slow server start:** the free API server sleeps. After 3 seconds the app says it is waking up and keeps
  retrying for up to 90 seconds.
- **Lost connection:** a recorded note stays on the phone ("Your note is safe"), is sent by itself when the
  signal returns, and has a Try sending now button.

## Run it locally

Start the API first (see `../api/README.md`), then:

```bash
cd web
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev                  # http://localhost:3000
```

The API allows `http://localhost:3000` by default.

## Deploy on Vercel

1. In Vercel, choose **Add New → Project** and import the GitHub repository.
2. Set **Root Directory** to `web`. Vercel detects Next.js; keep the default build settings.
3. Under **Environment Variables**, add `NEXT_PUBLIC_API_URL` = `https://family-radio-sarvam.onrender.com`
   (your Render API address, no slash at the end).
4. Press **Deploy**. Note the address Vercel gives you, for example `https://family-radio.vercel.app`.
5. In Render, open the API service → **Environment** and set `WEB_ORIGINS` to that Vercel address
   (comma-separate several, for example your custom domain too). Save; Render redeploys the API.
   Without this the browser blocks the app's calls to the API.

Microphone recording needs HTTPS, which Vercel gives you. It will not work on a plain `http://` address
except `localhost`.

## Phone test checklist

Use one real iPhone (Safari) and one real Android phone (Chrome), on mobile data for at least one step.
Open `/` on the API's address first if it has been idle, so it wakes up.

Phone A (iPhone)
- [ ] Open the Vercel link. The welcome screen fits the screen without sideways scrolling.
- [ ] Start a family with a phone number. The invite screen shows a code.
- [ ] Share on WhatsApp opens WhatsApp with the message and link.
- [ ] Tap Speak first. Safari asks for the microphone; allow it.
- [ ] Record about 10 seconds. The counter runs. Tap the square. Play your preview: you hear yourself.
- [ ] Add to the show. Today shows your name, the seconds and the language.

Phone B (Android)
- [ ] Open the WhatsApp link. The join screen greets you with the family name.
- [ ] Join in English, without a phone number. Today shows phone A's note and "1 of 2 have spoken".
- [ ] Record a note. Chrome asks for the microphone; allow it. Add to the show.

Both phones
- [ ] Tap Listen. "Making your show" appears, then the show, in about half a minute.
- [ ] Play: you hear the host and both real voices. Switch Tamil/English: a show in the other language plays.
- [ ] Listening twice in the same language gives the same show straight away (no new making).
- [ ] On phone B, "Call <phone A's name>" shows a quote and Call now. Call now opens the dialler with the number.
- [ ] On the phone of the person suggested, there is no Call card for themselves.

Hard cases
- [ ] Block the microphone in the browser settings, tap Speak: "We can't hear you yet" appears. Allow it, Try again works.
- [ ] Record a note, turn on airplane mode, tap Add to the show: "Your note is safe". Turn airplane mode off: it sends by itself.
- [ ] Leave the API idle 20 minutes, then open the app: "Waking up the radio" appears and then the app loads.
- [ ] Family → Delete my note from today: the note disappears from Today on both phones.

Write down every problem the family hits, in their words.
