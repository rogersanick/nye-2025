# The Year of the Thirteenth Cat

A family New Year's site for 2027. Guests write down a goal, a lucky cat carries it, and Greg reads
every goal aloud from Denver. Each goal becomes a lantern in the 3D sky behind the page.

Last year's site is kept at the git tag `nye-2026-final`.

## Run it

```bash
npm install
npx vercel link            # once
npx vercel env pull .env.local
npm run dev                # site and /api together
```

`npm run db:setup` creates the tables. It is safe to run again.

## How it works

- **Site:** React, Vite, Tailwind and react-three-fiber. `src/pages/Party.tsx` is the page and `src/scene` is the 3D.
- **3D in the page:** 3D things follow empty boxes marked `data-slot`, so CSS decides where they go (`src/scene/slots.ts`).
- **Server:** functions in `/api`. Goals and updates are in Neon Postgres (`db/schema.sql`), videos in Vercel Blob.
- **Greg:** `/greg`, with the password in `GREG_PASSWORD`. He sees the full goals, this year's and last year's, ticks them off as he reads, and posts his video or a YouTube link.
- **Going live:** Greg streams from `/greg` in the browser through LiveKit (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`). While he is on, the stream takes the place of the opening of the front page. His device records, keeps every few seconds in the browser's database, and posts the recording when he stops. `/greg?practice` and `/?practice` do the same in a room nobody else sees. The free plan allows 100 people at once and 5,000 watching minutes a month, then stops.
- **Last year's goals:** `npm run import:last-year` brings them in (see the top of `scripts/import-last-year.mjs`). They are on `/last-year`, where people say how it went without logging in. The main page links there once there are any.
- **Dates:** the year and the closing time are in `src/lib/party.ts`. Goals are stored by year, so older ones stay.
- **Cats with bones:** each is a painting in `art/` that gets volume, a skeleton, eyelids and animations in Blender. `scripts/cats/build.sh` rebuilds them (needs Blender and `uv`). Bones are in `scripts/cats/cats.py` and movements in `scripts/cats/motion.py`.
- **Drawn cats:** the gallop in the sky and the silly ones (box, washing, belly, pounce, tail, hanging) are played frame by frame. Every frame was painted over photographs of real cats; the gallop is Eadweard Muybridge's from 1887. `uv run scripts/cats/sheets.py` cuts `art/sheets/` into frames, and `src/lib/antics.ts` says what they do and for how long.
- **The story:** the Chinese folk tale of the Great Race. The words are in `Party.tsx`, the tapestry for each part in `Scene.tsx`.
