#!/usr/bin/env python3
"""Render a silent animatic of the Huntly World tour script for dev builds.

One card per beat, held for that beat's length, so the in-app flow (autoplay,
Skip, progress bar, end card) can be tried before the real video exists.
Keep BEATS in step with docs/intro-video.md.

Needs ffmpeg with drawtext (Homebrew's has it) and the app's node_modules for
the fonts. Run from apps/mobile:

    python3 scripts/make-intro-placeholder.py
"""
import os
import subprocess
import tempfile
import textwrap

BEATS = [
    {
        "title": "Hello",
        "start": "0:00",
        "seconds": 9,
        "screen": "Close on the Clubhouse on a phone. Pull back to Scott holding it, outdoors.",
        "vo": "Hello explorers, and hello grown-ups! I'm Scott, and this is Huntly World. "
        "Let me show you around. It'll only take a minute.",
    },
    {
        "title": "Your Clubhouse and your team",
        "start": "0:09",
        "seconds": 18,
        "screen": "Clubhouse. Tap the guide's message card. Scroll to the team race card, open the team race.",
        "vo": "This is your Clubhouse. Your guide sits right at the top and always tells you what to do next. "
        "You've just joined your team, so everything you do from now on earns points for them. "
        "Every month, the team with the most points wins the race. So keep your team at the top!",
    },
    {
        "title": "Missions",
        "start": "0:27",
        "seconds": 25,
        "screen": "Missions tab. Open a mission: story, get-ready checklist, a step, a photo, the badge.",
        "vo": "Tap Missions to find your adventures. New ones arrive every week, and each one is part of the story. "
        "Your mission tells you what to get ready, then guides you step by step. "
        "Snap a photo of what you find, earn a badge, and win the biggest points for your team.",
    },
    {
        "title": "Explore",
        "start": "0:52",
        "seconds": 22,
        "screen": "Explore map with card spots. A child and grown-up on a path. Pack opens, card goes in the binder.",
        "vo": "Out for a walk? Tap Explore. Cards are hidden at real places near you, in parks and along paths. "
        "Walk up to a spot together, collect the card, and it goes straight into your binder. "
        "Every card is more points for your team. Just remember: grown-up close by, "
        "and eyes on the path, not the screen.",
    },
    {
        "title": "The campfire",
        "start": "1:14",
        "seconds": 14,
        "screen": "Campfire tile on the Clubhouse. The captains, the story so far, a family's mission photo.",
        "vo": "And every week, we gather round the campfire. The captains catch you up on the story so far, "
        "and share some of the best photos from your missions. Maybe even yours!",
    },
    {
        "title": "Your first mission",
        "start": "1:28",
        "seconds": 12,
        "screen": "Scott outdoors. The \"Your first mission\" card. Scott waves.",
        "vo": "So that's Huntly World. Your first mission is waiting for you in the Clubhouse. "
        "Grab your grown-up, get ready, and off you go. See you out there, explorers!",
    },
]

W, H, FPS = 720, 1280, 5
MARGIN = 56
FOREST, SUNBEAM, MUTED, EMBER = "0x1E3B2C", "0xF4E7CC", "0xB9C9B4", "0xE8642C"

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
FONTS = os.path.join(APP, "node_modules", "@expo-google-fonts")
DISPLAY = os.path.join(FONTS, "bricolage-grotesque", "800ExtraBold", "BricolageGrotesque_800ExtraBold.ttf")
BODY = os.path.join(FONTS, "atkinson-hyperlegible-next", "400Regular", "AtkinsonHyperlegibleNext_400Regular.ttf")
BODY_BOLD = os.path.join(FONTS, "atkinson-hyperlegible-next", "700Bold", "AtkinsonHyperlegibleNext_700Bold.ttf")
OUT = os.path.join(APP, "assets", "video", "intro-placeholder.mp4")


def text_filter(tmp, name, text, font, size, colour, y, line_spacing=10, x=MARGIN):
    path = os.path.join(tmp, f"{name}.txt")
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return (
        f"drawtext=fontfile='{font}':textfile='{path}':expansion=none:fontsize={size}:"
        f"fontcolor={colour}:x={x}:y={y}:line_spacing={line_spacing}"
    )


def render_beat(tmp, i, beat, total):
    title = textwrap.fill(beat["title"], 18)
    screen = textwrap.fill(beat["screen"], 38)
    vo = textwrap.fill(beat["vo"], 31)
    end = beat["start"]
    title_lines = title.count("\n") + 1
    screen_lines = screen.count("\n") + 1

    y = 96
    filters = [
        f"drawbox=x={MARGIN}:y={y}:w=316:h=40:color={EMBER}:t=fill",
        text_filter(tmp, f"{i}tag", "DEV PLACEHOLDER: SCRIPT", BODY_BOLD, 20, "white", y + 9, x=MARGIN + 14),
    ]
    y += 64
    filters.append(text_filter(tmp, f"{i}beat", f"{i + 1} of {total}  ·  from {end}  ·  {beat['seconds']}s", BODY, 24, MUTED, y))
    y += 50
    filters.append(text_filter(tmp, f"{i}title", title, DISPLAY, 58, "white", y, 6))
    y += title_lines * 66 + 34
    filters.append(text_filter(tmp, f"{i}sl", "ON SCREEN", BODY_BOLD, 20, SUNBEAM, y))
    y += 34
    filters.append(text_filter(tmp, f"{i}screen", screen, BODY, 28, MUTED, y, 8))
    y += screen_lines * 37 + 38
    filters.append(text_filter(tmp, f"{i}vl", "SCOTT", BODY_BOLD, 20, SUNBEAM, y))
    y += 34
    filters.append(text_filter(tmp, f"{i}vo", vo, BODY_BOLD, 34, "white", y, 12))

    seg = os.path.join(tmp, f"seg{i}.mp4")
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "lavfi", "-i", f"color=c={FOREST}:s={W}x{H}:r={FPS}:d={beat['seconds']}",
            "-vf", ",".join(filters),
            "-c:v", "libx264", "-tune", "stillimage", "-crf", "28", "-pix_fmt", "yuv420p",
            seg,
        ],
        check=True,
    )
    return seg


def main():
    for font in (DISPLAY, BODY, BODY_BOLD):
        if not os.path.exists(font):
            raise SystemExit(f"Missing font {font}. Run npm install in apps/mobile first.")
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        segs = [render_beat(tmp, i, b, len(BEATS)) for i, b in enumerate(BEATS)]
        listing = os.path.join(tmp, "list.txt")
        with open(listing, "w") as f:
            f.writelines(f"file '{s}'\n" for s in segs)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listing,
             "-c", "copy", "-movflags", "+faststart", OUT],
            check=True,
        )
    print(f"Wrote {OUT} ({os.path.getsize(OUT) // 1024} KB, {sum(b['seconds'] for b in BEATS)}s)")


if __name__ == "__main__":
    main()
