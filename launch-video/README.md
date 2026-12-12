# Cramly launch video

A 20-second startup video (1920×1080, plus a 1080×1920 vertical cut for TikTok and Reels) for Cramly, built with [Remotion](https://www.remotion.dev). It uses Cramly's palette, DM Sans and Lora, and the app icon.

Scenes (`src/scenes.tsx`): intro, "six tabs" problem, features, flashcard review, Focus room and Crams, outro with pricing. `src/CramlyLaunch.tsx` sequences them with transitions; scenes switch to a stacked layout when the composition is taller than wide.

Audio (`src/Soundtrack.tsx`): a music bed plus whooshes, card flip, timer ticks and coin sounds, all synthesized by `scripts/make-audio.py` (numpy/scipy) into `public/audio/`, so there are no third-party samples or licenses.

```sh
cd launch-video
npm ci
npm run dev                                                # Remotion Studio: preview and edit
npx remotion render CramlyLaunch out/cramly-launch.mp4                   # 16:9 MP4
npx remotion render CramlyLaunchVertical out/cramly-launch-vertical.mp4  # 9:16 MP4
python3 scripts/make-audio.py                                            # regenerate audio
```

Rendered files go to `out/`, which is not committed. Remotion's agent skills live in `.agents/skills/`.

Remotion is free for individuals and companies of up to 3 people; larger teams need a [company license](https://www.remotion.dev/docs/license).
