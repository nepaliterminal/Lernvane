import { randomBytes } from "node:crypto";
import { privateHeaders } from "./security.js";

const features = [
  [
    "Notes and subjects",
    "Keep class notes by subject, search them and read them section by section.",
  ],
  [
    "Flashcards that come back",
    "Daily review with spaced repetition brings each card back right before you forget it.",
  ],
  [
    "Quizzes and a mistake bank",
    "Practice with scored quizzes. Missed questions are saved so you can try them again.",
  ],
  [
    "A planner for real weeks",
    "Assignments, exam countdowns, streaks and a Pomodoro timer in one calendar.",
  ],
  [
    "An AI study coach",
    "Ask questions about your own notes and turn them into study sets and guides.",
  ],
  [
    "Progress you can see",
    "Topic mastery, grade scenarios and attempt history show what to study next.",
  ],
];

const styles = `*{box-sizing:border-box}
body{margin:0;background:#f3eee3;color:#312e28;font:16px/1.6 system-ui,sans-serif}
a{color:#a65035}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:22px 0}
.brand{display:inline-flex;align-items:center;gap:10px;font-size:25px;font-weight:750;color:inherit;text-decoration:none}
.brand img{width:34px;height:34px;border-radius:9px}
nav{display:flex;gap:8px;align-items:center}
.button{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:10px 20px;border-radius:12px;border:1px solid #a65035;font-weight:650;text-decoration:none}
.primary{background:#a65035;color:#fff}
.secondary{background:transparent;color:#a65035}
.quiet{border-color:transparent}
.hero{padding:56px 0 40px;max-width:720px}
.eyebrow{font-size:12px;letter-spacing:2px;color:#897b66;text-transform:uppercase}
h1{font:clamp(38px,7vw,60px)/1.08 Georgia,serif;margin:14px 0 18px}
.lede{font-size:19px;color:#5f584c;margin:0 0 28px}
.actions{display:flex;flex-wrap:wrap;gap:12px}
.note{font-size:14px;color:#746d60;margin-top:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;padding:16px 0 40px;margin:0;list-style:none}
.card{background:#fffcf5;border:1px solid #ded8cc;border-radius:18px;padding:24px;box-shadow:0 12px 40px #594b270d}
h2{font:26px/1.25 Georgia,serif;margin:0 0 12px}
h3{font-size:17px;margin:0 0 6px}
.card p{margin:0;color:#746d60}
.plans{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:20px;margin-bottom:40px}
.plans p{margin:0;color:#5f584c}
footer{border-top:1px solid #ded8cc;padding:22px 0 36px;font-size:14px;color:#746d60;display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between}
a:focus-visible{outline:3px solid #a65035;outline-offset:3px}
@media(max-width:520px){.hero{padding-top:28px}.actions .button{flex:1 1 100%}nav .button:not(.quiet){display:none}}
@media(prefers-color-scheme:dark){:root{color-scheme:dark}body{background:#1d211e;color:#efeee4}a,.secondary{color:#e4a08b}.button{border-color:#e4a08b}.primary{background:#e4a08b;color:#25251f}.quiet{border-color:transparent}.lede,.plans p{color:#c9cbbf}.eyebrow,.note,.card p,footer{color:#afb4a7}.card{background:#262c27;border-color:#3a433b;box-shadow:none}footer{border-color:#3a433b}a:focus-visible{outline-color:#e4a08b}}`;

// Public landing page for signed-out visitors. It reads no session or study data.
export function homePage() {
  const nonce = randomBytes(18).toString("base64");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#f3eee3">
<meta name="description" content="Lernvane is a calm study workspace for notes, flashcards, quizzes and planning. Try the demo with no account.">
<meta name="application-name" content="Lernvane">
<meta name="apple-mobile-web-app-title" content="Lernvane">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="/workspace/manifest.webmanifest" crossorigin="use-credentials">
<link rel="apple-touch-icon" href="/workspace/icon-192.png">
<link rel="icon" href="/workspace/icon.svg">
<title>Lernvane · A little progress, every day</title><style nonce="${nonce}">${styles}</style></head>
<body><div class="wrap">
<header><a class="brand" href="/"><img src="/workspace/icon.svg" alt="">Lernvane.</a>
<nav aria-label="Account"><a class="button quiet secondary" href="/signin">Log in</a><a class="button secondary" href="/signin?signup">Sign up</a></nav></header>
<main>
<section class="hero" aria-labelledby="home-title">
<div class="eyebrow">Your study workspace</div>
<h1 id="home-title">A little progress, every day.</h1>
<p class="lede">Lernvane keeps your notes, flashcards, quizzes and study plan in one calm place, on your phone or laptop. Study a little each day and watch it add up.</p>
<div class="actions"><a class="button primary" href="/demo">Try the demo</a><a class="button secondary" href="/signin?signup">Sign up free</a></div>
<p class="note">The demo needs no account. It opens a sample workspace that stays on this device.</p>
</section>
<section aria-labelledby="features-title"><h2 id="features-title">Everything you need to study</h2>
<ul class="grid">${features.map(([title, text]) => `<li class="card"><h3>${title}</h3><p>${text}</p></li>`).join("")}</ul></section>
<section class="card plans" aria-labelledby="plans-title"><div><h2 id="plans-title">Start free</h2><p>The Free plan covers notes, flashcards, quizzes and the planner. Pro and Max add more AI help and study tools.</p></div><a class="button primary" href="/signin?signup">Create a free account</a></section>
</main>
<footer><span>© Lernvane</span><span><a href="/demo">Try the demo</a> · <a href="/signin">Log in</a></span></footer>
</div></body></html>`;
  return new Response(html, {
    headers: privateHeaders({
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${nonce}'; img-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }),
  });
}
