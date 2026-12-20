# Huntly World tour video: script and plan

A short recorded video that plays inside the app the first time a family reaches the Clubhouse, to cut first-session drop-off. Families can watch it again from Settings.

## What it has to do

New families finish sign-up, open their guide's secret message, land in the Clubhouse, and some don't come back. The video's job is to get them from "what is this?" to "let's do the first mission" in under two minutes. It needs to:

1. Show them where things are: Clubhouse, Missions, Explore, the team race and the campfire.
2. Explain why it matters: everything they do scores points for their team.
3. End on one clear next step: start the first mission. The end card in the app has a "Start our first mission" button that goes straight to it.

## Where it plays

```
Sign-up ─► Guide's secret message ─► Clubhouse ─► (0.7s) tour plays ─► "Start our first mission"
                    │
                    └─ "Save it for the morning" (evenings) ─► the tour waits until the message is opened
```

- **Once, by itself**, for families who have just finished sign-up. Never for existing families, and never for someone signing in on a new phone.
- **After the secret message**, so the child's first moment stays the guide's. The message ends "Your first mission is waiting in the Clubhouse", and the video picks up from there.
- If the family saves the message for the morning, the tour waits too.
- If the Clubhouse isn't reached within 3 days of sign-up, the autoplay is dropped. It's still in Settings.
- **Skip** is always on screen. Closing the app halfway counts as watched (it won't autoplay twice).
- The notifications prompt waits until the tour has finished or been skipped, so it never pops up over it.
- **Replay:** Me → Grown-ups → Settings → Help → *Watch the Huntly World tour*. The row only appears once a video is live.

## Format

| | |
|---|---|
| Length | 90–100 seconds. Hard ceiling 2 minutes. |
| Shape | Portrait 9:16, 1080×1920. It fills the phone; the app letterboxes it on taller screens. |
| Who's watching | A child and a grown-up together, just after the secret message. Talk to the explorers; let the grown-ups overhear. |
| Look | You on camera outdoors for the open and close; screen recordings in between, with you in a small corner bubble or as voice-over. Tap rings on every tap (iOS screen recording doesn't show touches, so add them in the edit). |
| Safe zones | The app puts Skip/Close over the top-right corner and a progress bar along the bottom. Keep faces, captions and tap rings out of the top and bottom 8% of the frame. |
| Captions | Burnt in. Plenty of families will watch with the sound off. |
| Music | Light bed under the voice, ducked. No lyrics. |
| Team names | One video for all three teams, so never name Bears, Foxes or Otters on their own. Say "your team" and "your guide". If a guide shows on screen, show all three at some point. |
| File | H.264 + AAC MP4 with `faststart`, roughly 30–40 MB. Encoding command under "Publishing a cut". |

## The script

Timings are a guide: about 230 spoken words at a relaxed pace.

### 1. Hello (0:00 to 0:09)

**On screen:** Tight on a phone showing the Clubhouse. The camera pulls back to show you holding it, outdoors: a park bench or the edge of a wood. Lower third: *Scott · Huntly World*.

**Scott (to camera):**
> Hello explorers, and hello grown-ups! I'm Scott, and this is Huntly World. Let me show you around. It'll only take a minute.

### 2. Your Clubhouse and your team (0:09 to 0:27)

**On screen:** Screen recording of the Clubhouse. Tap ring on the guide's message card at the top. Scroll down to the team race card, tap it, and show the team race screen with all three teams.

**Scott (voice-over):**
> This is your Clubhouse. Your guide sits right at the top and always tells you what to do next. You've just joined your team, so everything you do from now on earns points for them. Every month, the team with the most points wins the race. So keep your team at the top!

### 3. Missions (0:27 to 0:52)

**On screen:** Tap the Missions tab. Scroll the list. Open a mission: the story intro, the "get ready" checklist, one step, taking a photo, then the badge reward.

**Scott (voice-over):**
> Tap Missions to find your adventures. New ones arrive every week, and each one is part of the story. Your mission tells you what to get ready, then guides you step by step. Snap a photo of what you find, earn a badge, and win the biggest points for your team.

### 4. Explore (0:52 to 1:14)

**On screen:** Tap Explore. The map with card spots nearby. Cut to real footage of a child and grown-up walking a path, from behind (no faces needed). The phone shows "You're close enough". The pack tears open, the card flips, and it drops into the binder.

**Scott (voice-over):**
> Out for a walk? Tap Explore. Cards are hidden at real places near you, in parks and along paths. Walk up to a spot together, collect the card, and it goes straight into your binder. Every card is more points for your team. Just remember: grown-up close by, and eyes on the path, not the screen.

### 5. The campfire (1:14 to 1:28)

**On screen:** The campfire tile on the Clubhouse. A campfire playing: the captains, the story so far, a family's mission photo on screen.

**Scott (voice-over):**
> And every week, we gather round the campfire. The captains catch you up on the story so far, and share some of the best photos from your missions. Maybe even yours!

### 6. Your first mission (1:28 to 1:40)

**On screen:** Back to you outdoors. Cut to the Clubhouse's "YOUR FIRST MISSION" card for a beat, then back to you waving. The app shows its end card with the "Start our first mission" button as soon as the video ends, so leave the last second clean, with no end slate of your own.

**Scott (to camera):**
> So that's Huntly World. Your first mission is waiting for you in the Clubhouse. Grab your grown-up, get ready, and off you go. See you out there, explorers!

## Check before recording

- **"New ones arrive every week"**: the Clubhouse shows the latest two missions and the email is "this week's missions". Confirm the weekly promise is one you want to make on camera.
- **"Every week, we gather round the campfire"**: confirm the cadence, and whether to name the day ("every Sunday evening").
- **Explore** is only in the UK, Ireland and the Philippines. Families elsewhere will hear about cards they can't find. If that's a real share of sign-ups, cut beat 4 to one line or record a second cut without it.
- **Mission photos at the campfire**: only use photos from families who have agreed, or the team's own demo family.
- **Screen recordings**: record on a demo account with a full-looking Clubhouse: a team race in progress, a few cards in the binder, a campfire replay available. No real children's names on screen.
- **Team neutral**: record the screen walkthrough on one team, but show all three guides somewhere (the team race screen does this for free).

## Publishing a cut

1. Encode the master (keeps it small and quick to start):

   ```bash
   ffmpeg -i master.mov -vf "scale=1080:1920:flags=lanczos" -c:v libx264 -profile:v high -preset slow -crf 24 -maxrate 3M -bufsize 6M -c:a aac -b:a 128k -movflags +faststart intro-2027-01-v1.mp4
   ```

2. Upload it to the `app-videos` bucket in Supabase Storage, under `intro/`. Use a new file name for every cut so phones never get a cached old one.
3. Optionally export the first frame as a poster, shown while the video loads on a slow connection:

   ```bash
   ffmpeg -i intro-2027-01-v1.mp4 -frames:v 1 -q:v 3 intro-2027-01-v1.jpg
   ```

4. Point the app at it (SQL editor, or the admin app later):

   ```sql
   insert into public.app_videos (slug, video_url, poster_url, is_active)
   values (
     'intro',
     'https://<project>.supabase.co/storage/v1/object/public/app-videos/intro/2027-01-v1.mp4',
     'https://<project>.supabase.co/storage/v1/object/public/app-videos/intro/2027-01-v1.jpg',
     true
   )
   on conflict (slug) do update
     set video_url = excluded.video_url, poster_url = excluded.poster_url,
         is_active = excluded.is_active, updated_at = now();
   ```

5. To pull it, set `is_active = false`. The Settings row disappears and the autoplay stops, with no app release needed.

The app code can ship before the video exists. Until there's an active row, release builds behave exactly as they do today.

## How it's built

| Piece | Where |
|---|---|
| Table + public bucket | `supabase/migrations/20261220120000_app_videos.sql` |
| Which video, and the once-only flag | `apps/mobile/services/introVideoService.ts` |
| Player (Skip/Close, tap to pause, progress bar, end card) | `apps/mobile/components/IntroVideoPlayer.tsx` |
| Who opens it, and holding back the notifications prompt | `apps/mobile/contexts/IntroVideoContext.tsx` |
| Queued at the end of sign-up | `apps/mobile/app/sign-up/finish.tsx` |
| Played on the first Clubhouse visit | `apps/mobile/app/(tabs)/index.tsx` |
| Replay row | `apps/mobile/app/(tabs)/settings.tsx` |
| Dev-only animatic of this script | `apps/mobile/assets/video/intro-placeholder.mp4`, made by `apps/mobile/scripts/make-intro-placeholder.py` |

expo-video is already in the native build (the campfire uses it), so this can go out as an over-the-air update.

Dev builds play the animatic whenever there's no active row, with a "DEV PLACEHOLDER" tag in the corner. Release bundles don't include the file.

## Not in this change

- **Measuring it.** The app has no analytics events, so there's no way yet to tell whether the tour reduces drop-off, or where people skip. The cheapest fix is a small `intro_video_views` table (started, furthest point reached, skipped or finished, tapped "Start our first mission"), compared against first-mission completion for families who signed up before and after.
- **A second chance for skippers.** A small "Watch the 90-second tour" card on the Clubhouse for the first few days, for families who skipped.
- **Uploading from the admin app**, like campfire videos, instead of Storage plus SQL.
