import { evening, eveningStyle } from "./sunset.js";
import { randomBytes } from "node:crypto";
import { uncachedHeaders } from "./security.js";
import { siteUrl } from "./seo.js";

const title = "Lernvane — Study Planner and Test Prep for Grades 5–12";
const description =
  "Study for your next test with a short plan that follows what your class is learning. Lernvane is for grades 5–12. Try the free demo without an account.";
const image = new URL("og-image.png", siteUrl).href;
const imageAlt = "Lernvane — Get ready for your next test.";
const structuredData = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "Lernvane", url: siteUrl, description },
    {
      "@type": "SoftwareApplication",
      name: "Lernvane",
      url: siteUrl,
      description,
      applicationCategory: "EducationalApplication",
      audience: {
        "@type": "EducationalAudience",
        educationalRole: "student",
        audienceType: "Students in grades 5–12",
      },
    },
  ],
});

const features = [
  [
    "Lazy mode",
    "Don’t feel like studying? Lazy mode shows only your next test and a 10-minute plan for it.",
  ],
  [
    "Follows your school’s pacing",
    "The curriculum coach tracks your school, county and state pacing by week and quarter, even when your teacher reorders units. Import a pacing guide from a screenshot.",
  ],
  [
    "Next-test forecast",
    "Predicts what your next test covers from the last few weeks of class and your mistakes, then starts daily prep two weeks before it.",
  ],
  [
    "Graded test snap",
    "Snap a photo of a graded test, confirm what you got wrong and turn it into practice.",
  ],
  [
    "Teach it back",
    "Explain a topic like you’re teaching a classmate. The coach says what’s right, what to fix and what to explain next.",
  ],
  [
    "Class pacing invite links",
    "Share one link so your classmates follow the same current week and see when the teaching order changes.",
  ],
];

const styles = `*{box-sizing:border-box}
body{margin:0;background:#f3eee3;color:#312e28;font:16px/1.6 system-ui,sans-serif}
a{color:#a65035}
.wrap{max-width:1040px;margin:0 auto;padding:0 24px}
header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:22px 0}
.brand{display:inline-flex;align-items:center;gap:10px;font-size:25px;font-weight:750;color:inherit;text-decoration:none}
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
@media(max-width:520px){.hero{padding-top:28px}h1{font-size:36px}.actions .button{flex:1 1 100%}nav .button:not(.quiet){display:none}}

${eveningStyle}
.button{border-color:#ffbc80;border-radius:8px}
.primary{background:#ffbc80;color:#21182a}
.quiet{border-color:transparent}
footer{border-color:#454055}
.evening{height:clamp(135px,18vw,210px);margin:0 -24px;border-radius:12px}
.hero{padding-top:24px}
@media(max-width:420px){.wrap{padding:0 16px}.evening{margin:0 -16px}.brand{font-size:22px}}`;

// Public landing page for signed-out visitors. It reads no session or study data.
export function homePage() {
  const nonce = randomBytes(18).toString("base64");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#191824">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${siteUrl}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Lernvane">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${siteUrl}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${imageAlt}">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json" nonce="${nonce}">${structuredData}</script>
<meta name="application-name" content="Lernvane">
<meta name="apple-mobile-web-app-title" content="Lernvane">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="/workspace/manifest.webmanifest" crossorigin="use-credentials">
<link rel="apple-touch-icon" href="/workspace/apple-touch-icon.png">
<link rel="icon" href="/workspace/icon.svg" type="image/svg+xml">
<style nonce="${nonce}">${styles}</style></head>
<body><div class="wrap">
<header><a class="brand" href="/"><img src="/workspace/icon.svg" width="34" height="34" alt="">Lernvane</a>
<nav aria-label="Account"><a class="button quiet secondary" href="/signin">Log in</a><a class="button secondary" href="/signin?signup">Sign up</a></nav></header>
${evening}
<main>
<section class="hero" aria-labelledby="home-title">
<div class="eyebrow">Built by a 6th grader, for classmates who’d rather not study</div>
<h1 id="home-title">The least work it takes to not fail your next test.</h1>
<p class="lede">Lernvane helps students in grades 5–12 study for their next test. It follows what your class is learning this week and gives you a short plan so you can get back to your day.</p>
<div class="actions"><a class="button primary" href="/demo">Try the demo</a><a class="button secondary" href="/signin?signup">Sign up free</a></div>
<p class="note">The demo needs no account. It opens a sample workspace that stays on this device.</p>
</section>
<section aria-labelledby="features-title"><h2 id="features-title">What other study sites don’t do</h2>
<ul class="grid">${features.map(([title, text]) => `<li class="card"><h3>${title}</h3><p>${text}</p></li>`).join("")}</ul></section>
<section class="card plans" aria-labelledby="plans-title"><div><h2 id="plans-title">Start free</h2><p>Notes, flashcards, quizzes and the planner are free. Pro and Max add more AI help and study tools.</p></div><a class="button primary" href="/signin?signup">Create a free account</a></section>
</main>
<footer><span>© Lernvane</span><span><a href="/demo">Try the demo</a> · <a href="/signin">Log in</a></span></footer>
</div></body></html>`;
  return new Response(html, {
    headers: uncachedHeaders({
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }),
  });
}
