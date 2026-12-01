# Cramly launch video

A 20-second 1920×1080 startup video for Cramly, built with [Remotion](https://www.remotion.dev). It uses Cramly's palette, DM Sans and Lora, and the app icon.

Scenes (`src/scenes.tsx`): intro, "six tabs" problem, features, flashcard review, Focus room and Crams, outro with pricing. `src/CramlyLaunch.tsx` sequences them with transitions.

```sh
cd launch-video
npm ci
npm run dev                                                # Remotion Studio: preview and edit
npx remotion render CramlyLaunch out/cramly-launch.mp4     # export MP4
```

Rendered files go to `out/`, which is not committed. Remotion's agent skills live in `.agents/skills/`.

Remotion is free for individuals and companies of up to 3 people; larger teams need a [company license](https://www.remotion.dev/docs/license).
