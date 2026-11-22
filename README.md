# Cramly

A mobile-first study workspace for Safari and desktop browsers. It preserves Cramly’s cream-and-rust identity, Google sign-in configuration, existing access-code hashes and grounded study-set generator. The classic interface remains at `/index.html`; `/` opens the new workspace after deployment.

## Development

Use Node.js 22+:

```sh
npm ci
npm start -- --port 5173
npm run check
npm test
npm run build
npm run preview -- --port 4173
```

Development and production preview serve the app at `/workspace/`. Vite builds into `docs/workspace/` without overwriting the classic `docs/` files. Vercel serves `docs/` and rewrites `/` to the new workspace. The existing production domain is <https://cramly.krynolux.work>; opening a PR does not deploy the branch there.

There are no pre-commit hooks. CI runs TypeScript, existing auth/generator tests, learning-policy tests and a production build. Generated output is not committed.

## Free and Pro

| Area | Free | Pro · $5.99/month offer |
| --- | --- | --- |
| Workspace | Overview, notes, 5 subjects | Unlimited subjects |
| Flashcards | 100 cards, daily review | Unlimited cards, rating-based spaced repetition, CSV export |
| Quizzes | Manual creation, scored practice, 5 cloud study sets/day | 100 cloud generations/day fair use, adaptive practice, timed exams |
| Tutor | 10 messages/day | 300 messages/day and weak-topic context |
| AI writing | — | Guides, summaries, essay feedback (100 requests/tool/day) |
| Files | Text and Markdown | Text-based PDF/textbooks, up to 10 MB and 200 pages |
| Organization | Goals, streaks, Pomodoro, calendar and assignments | Custom sessions and automatic revision scheduling |
| Progress | Study overview, weighted grade calculator | Topic mastery, knowledge maps, attempt history and grade scenarios |
| Portability | Full JSON backup/restore | Markdown note/guide and card CSV exports |
| Appearance | Responsive light/dark themes, iPhone home-screen icons | Same |

Missed quiz questions enter the mistake bank automatically; entries can also be added manually. Adaptive generation requests foundational, standard or advanced questions according to the last three subject scores, emphasizing topics below 70%. Adaptive ordering separately brings weaker topics first. Generated questions are attributed to their study-set topic rather than individually classified by AI.

Automatic revision uses more frequent 30-minute sessions for subjects below 60% average accuracy; otherwise it schedules 20-minute reviews at wider intervals, never after the exam date. Grade projection is a transparent scenario based on entered weights and current average, not a trained forecast or official grade. Analytics use actual answers and completed focus sessions; starter notes and tasks are sample content, not fabricated progress.

## AI and privacy

Pollinations remains the default provider; Gemini 2.5 Flash is optional with a personal browser-saved key. The existing grounded-answer validation and local fallback are retained. Local mode creates rule-based flashcards and questions from definitions; it is **not AI**. Cloud generation failures save explicitly labeled local output without consuming the cloud allowance. Tutor, guides, summaries and essay review never fabricate fallback answers: provider failures show an error and do not use allowance.

Cloud requests send selected material to the provider: up to 60,000 note characters and 12,000 characters per tutor/essay message. A Gemini key is stored only in that browser’s local storage; clear its field and save to remove it. Don’t save one on a shared device. PDF extraction happens locally with PDF.js. Scanned/OCR and encrypted textbooks are unsupported.

Pro requests take precedence over queued Free requests in the **same browser’s** two-request queue, not in the provider’s infrastructure. Provider availability, CORS, quotas and model support are outside Cramly’s control.

## Accounts and local data

This remains a static MVP. Data is saved on every edit in local storage, namespaced by Firebase UID or a separate guest workspace. Optional Google sign-in does not sync across devices. It uses the existing public config in `docs/firebase-config.js`; authorize deployment domains and localhost in Firebase Authentication. Sign-in failures are explicit and do not prevent local study.

Classic `cramly:v1` data is never removed. Settings can copy saved classic decks into the first subject; originals remain. Existing access expiry and redeemed-code tracking are retained. Access codes and AI settings remain browser-level, not account-level licenses. Backups contain study data, **not keys or access credentials**. Clearing browser data removes work and local Pro access. There is no server-enforced entitlement, cloud backup or cross-device subscription. Technical users can reset client limits; they are not secure billing enforcement.

Focus timing uses a wall-clock deadline so a suspended Safari tab catches up. Keep the workspace open until completion is logged; closing/reloading ends the timer. iPhone: open in Safari → Share → Add to Home Screen. No service worker is registered; an internet connection is required to load the app.

## Billing and preview

The offer is **$5.99/month**, but checkout is deliberately disabled in both interfaces until verified billing and a subscription backend are connected. This PR does not charge anyone. Existing codes still unlock Pro for 31 days. `node scripts/make-codes.mjs N` must run in an owner-controlled terminal; never generate codes into logs or CI.

For preview only, set `VITE_ENABLE_PRO_PREVIEW=true` when building/serving. Plans then offers an explicit free Pro preview, clearly distinguished from a paid subscription. Ordinary production builds disable it. Monetization still needs a payment provider, authenticated server-side entitlements, verified webhooks and server-enforced quotas.
