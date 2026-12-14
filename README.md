# Lernvane

A mobile-first study workspace for Safari and desktop browsers. It includes optional Google sign-in and a grounded study-set generator. The classic interface remains at `/index.html`; `/` opens the new workspace after deployment.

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

Development and production preview serve the app at `/workspace/`. Vite builds into `docs/workspace/` without overwriting the classic `docs/` files. Vercel serves `docs/` and rewrites `/` to the new workspace. Opening a PR does not change a production deployment.

## Shipping on Cloudflare Workers Free

Follow the [Workers staging and cutover checklist](CLOUDFLARE.md). The Worker must run before **every** asset; a static Pages upload would bypass the password gates and omit billing. The checked-in configuration targets staging only.

## Alternative Netlify Free deployment

Use the [Netlify deployment checklist](NETLIFY.md). Do **not** upload `docs/` to Netlify Drop: a static-only deploy would omit both the password gates and the payment handlers. The Netlify build places private assets inside a Node Function; the public directory contains only a fallback 404.

## Existing Vercel deployment (before cutover)

Only pushes to `main` trigger a Git deployment. Test feature branches locally or in GitHub Actions; don't start manual Vercel previews for routine PR checks.

Vercel checks the target database schema before building. Set the server-only `CRAMLY_DATABASE_URL` in the Vercel build environment. A missing URL, an unreachable database, or missing Class Pacing invite or shared rate-limit schema fails the build only when `VERCEL_ENV=production` or `DB_CHECK_STRICT=1`; otherwise it prints a warning and lets the build continue. Apply [`scripts/class-pacing.sql`](scripts/class-pacing.sql) and [`scripts/rate-limits.sql`](scripts/rate-limits.sql) to the target database before deploying, with the deployment owner's approval for production. The check only reads schema metadata; it does not apply migrations. Run `DB_CHECK_STRICT=1 npm run db:check` with the target environment's database URL for a strict preflight. Plain local `npm run build` does not need a database.

To ship several PRs in one production deployment:

1. Create a shared `release/<name>` branch from current `main`. Update older feature branches with the main-only deploy policy before pushing more changes.
2. Target the feature PRs at that release branch. Merge each only after CI and review pass against the new base.
3. Open one PR from the release branch into `main`. Check the combined changes, then merge once. Merging each feature straight into `main`, even back-to-back, sends separate deployment triggers.

If Vercel rate-limits a release, leave the current deployment serving and wait for the stated reset before retrying the latest `main` once.

## Google accounts and owner dashboard

Signed-out visitors to `/` see a public homepage with **Try the demo** (`/demo`) and sign-up links; `/signin` is the account page (`/signin?signup` opens in create-account mode) and redirects signed-in visitors to `/`. The workspace, classic pages and APIs stay behind sign-in. Students log in or create an account with email and password or Google. Enable both providers under Firebase Authentication → Sign-in method. The hosted site verifies the Firebase ID token **on the server**, including classic pages and application assets. Only the app manifest and its three icon files are publicly readable so browsers can install Lernvane before sign-in. At `/admin`, sign in with an allowlisted Google account through Firebase, then enter the owner password and a six-digit code from your phone’s authenticator app. Plain `npm start` / `npm run preview` are unprotected development tools, not the protected deployment server.

Set these server-only variables on your host for each environment you deploy; never prefix them with `VITE_`, commit them, or paste them into chat:

| Variable | Purpose |
| --- | --- |
| `CRAMLY_ADMIN_PASSWORD` | Owner password, at least 12 characters |
| `CRAMLY_ADMIN_EMAILS` | Comma-separated allowlist of verified Google email addresses. No default: use the Google address you actually sign in with (e.g. `abhinaibbod@gmail.com` only if confirmed). |
| `CRAMLY_ADMIN_TOTP_SECRET` | Base32 authenticator setup key, generated locally as described below |
| `CRAMLY_SESSION_SECRET` | Stable random signing secret, at least 32 characters |
| `CRAMLY_DATABASE_URL` | PostgreSQL connection for admin lockouts, TOTP replay protection and audit history |

**Before deploying or merging:** Apply [`scripts/admin-security.sql`](scripts/admin-security.sql) to the target PostgreSQL database with the deploy role (or grant the application role access to the new tables and audit ID sequence). Run `node scripts/admin-totp-setup.mjs <owner-google-email>` in a private terminal, add the setup key or `otpauth://` URI to your authenticator, and save the key as the host's `CRAMLY_ADMIN_TOTP_SECRET` secret. Both outputs are secrets; don’t share or record them. You need the existing Firebase web settings at runtime and the deployed domain must be authorized in Firebase Authentication. Use separate setups for staging and production. Admin sign-in fails closed if the allowlist, authenticator setup, or working database is missing; the student sign-in flow does not use these new settings.

After setting or changing variables, redeploy. For a protected local build, bind the same variables securely into the shell, run `npm run build`, then `PORT=4186 npm run serve`. Open `/` for the visitor gate and `/admin` for owner sign-in. Vercel uses `proxy.js` on every path and the `/api/security` function; the local server uses the same gate and API handlers. Do not serve `docs/` directly as a substitute for the protected server.

Sessions use signed, HttpOnly, SameSite=Strict cookies, Secure over HTTPS. Visitor sessions last 12 hours; owner sessions last 30 minutes. Changing the admin password or authenticator key invalidates owner sessions; removing an email from the allowlist revokes access for that email. The signing secret invalidates all sessions, issued codes and Pro grants. Requests are same-origin checked. Five failed admin sign-ins within 15 minutes lock the source IP and/or verified eligible account for 15 minutes. Unverified requests count only against the source IP. Authenticator codes are accepted one 30-second step either side of server time and cannot be reused. Admin limits and replay protection are shared across instances; student sign-in retains its basic per-process cooldown.

The owner dashboard generates batches of 1–20 signed Pro codes, with 1–365 days of access and a 1–90 day activation window. Copy individual/all codes, reveal/hide them, or download a private CSV. Codes are **shareable, not single-use**, and cannot be individually revoked or counted. Generated batches stay in that tab’s memory only; copy/download before leaving. Redemption creates a verified Pro cookie independently of Stripe. Previously activated browser-local access and study data are retained.

**Admin activity** shows the latest 100 events: successful, failed and locked sign-ins, sign-outs, Pro-code generation and Max support replies. The database records time, source IP, verified allowlisted actor (when known), action and target IDs. It does not store passwords, authenticator codes, tokens, full Pro codes or support message text in the audit log. Code issuance and support replies fail closed if they cannot be audited. Restrict database access to this log; it contains account addresses and IPs and has no built-in automatic purge. The account gate does not encrypt local study data or downloaded backups. Vercel’s existing preview sign-in, if enabled, remains an additional outer gate.

There are no pre-commit hooks. CI runs TypeScript, existing auth/generator tests, learning-policy tests and a production build. Generated output is not committed.

## Free and Pro

For a protected local server using `.env.local`, build first, then run `node --env-file=.env.local server/serve.mjs`. `npm run serve` reads variables already set in the process environment. Both work on Node 22.0 and later.

| Area | Free | Pro · $5.99/month offer |
| --- | --- | --- |
| Workspace | Overview, notes, 5 subjects | Unlimited subjects, distraction-free note reader with text sizing and section-by-section reading |
| Flashcards | 100 cards, daily review | Unlimited cards, written recall, printable practice sheets, rating-based spaced repetition, seven-day review forecast, CSV export |
| Quizzes | Manual creation, scored practice, 3 cloud study sets/day | 10 cloud study sets/day, adaptive practice, timed exams |
| Tutor | 10 messages/day | 30 messages/day and weak-topic context |
| AI writing | — | Guides, summaries, essay feedback (5 combined requests/day) |
| Files | Text and Markdown | Text-based PDFs (up to 10 MB and 200 pages); single-page worksheet photos |
| Organization | Goals, streaks, Pomodoro, calendar and assignments | Subject exam countdowns with planned revision minutes, custom sessions and automatic revision scheduling |
| Progress | Study overview, weighted grade calculator | Topic mastery, knowledge maps, attempt history and grade scenarios |
| Portability | Full JSON backup/restore | Markdown notes/guides, card CSVs and upcoming planner calendar (.ics) exports |
| Appearance | Responsive light/dark themes, iPhone home-screen icons | Same |

In the Pro note editor, select the answer words within a line and choose **Make fill-in card**. Edit the blanked question and answer, then save a flashcard to the note’s subject. No AI credits are used.

Missed quiz questions enter the mistake bank automatically; entries can also be added manually. Adaptive generation requests foundational, standard or advanced questions according to the last three subject scores, emphasizing topics below 70%. Adaptive ordering separately brings weaker topics first. Generated questions are attributed to their study-set topic rather than individually classified by AI.

Automatic revision uses more frequent 30-minute sessions for subjects below 60% average accuracy; otherwise it schedules 20-minute reviews at wider intervals, never after the exam date. In Pro Insights, select one subject and enter its remaining assessment weight to try different scores without changing saved grades. The projection uses course-percentage weights, not a trained forecast or official grade. Analytics use actual answers and completed focus sessions; new workspaces start empty, ready for your own subjects, notes, cards, quizzes and assignments.

## AI and privacy

### Curriculum coach

Open **Curriculum coach** from the workspace navigation (or `/workspace/?coach`). Save your school, county/district or state/region, grade and course, then set the current quarter and week. Optional calendar pacing estimates the week from the school-year start and quarter length; it does not account for holidays or breaks, so manual pacing and a current-topic override take precedence.

**Import screenshot** reads printed English from PNG, JPEG or WebP images (up to 10 MB) on your device. Review and correct the recognized text, then choose **Add to curriculum** to fill empty labeled school/district/state, grade and course fields and append weekly topics and objectives. Supported pacing includes `Quarter 2`, `Weeks 1–2: Real numbers`, and week/topic tables; week ranges without a quarter use your current quarter, including calendar pacing. Existing details, source text, current pacing and topics are preserved; matching topics receive any new objective lines without duplicating them. Missing or unsupported details remain in the source text for you to complete manually; everything stays editable before **Save curriculum**. Reading screenshots does not call AI or use the coach allowance.

Paste or import a syllabus, pacing guide or standards document (TXT, Markdown or a text-based PDF, up to 10 MB / 40,000 extracted characters). Source links are references only, not automatically fetched or verified. Map topics to quarter/week ranges for a local 25-minute study routine and a one-click planner session. AI explanations, study plans and quizzes use the saved curriculum and share the existing tutor allowance on all plans. Without curriculum evidence the coach asks for clarification or labels general guidance instead of claiming an official school schedule.

The curriculum is saved with the current guest/account workspace and included in JSON and Max cloud backups. Files are read locally; asking the coach sends saved curriculum context and recent conversation to the existing protected AI provider. Live answers require the same server-side AI/database configuration described below; local setup, pacing and planner sessions do not.

If your teacher skips a unit, choose **My teacher changed the order** under this week’s focus. Select or name the unit being taught now and the skipped unit, then choose its return quarter/week and each unit’s duration. Review and save the two new ranges. This clears the old topic-text override, keeps the skipped unit in your curriculum, and brings it into focus when your selected week reaches the new range. Other units and existing Planner sessions are unchanged; no AI request is needed. A unit’s range must fit within one quarter.

### Share class pacing

Open **Class pacing** from the workspace sidebar, sign in, and create a schedule with your class's start date and ordered units. Copy the invite link for classmates. After joining, they can revisit the schedule under **My classes**, see the same current week (weeks change at midnight UTC), and pick up the owner's edits automatically while the schedule is open. Only the owner can edit or see the invite link in the workspace. Do not share it outside the class.

To enable class pacing, apply `scripts/class-pacing.sql` to the existing private PostgreSQL database configured by `CRAMLY_DATABASE_URL`. Until then the Class pacing page shows “Class pacing isn't set up yet,” and the rest of the workspace remains available. The app does not create or migrate database tables. Class pacing uses the existing Firebase sign-in and does not require a paid plan. Class schedules are separate from personal curriculum, notes, and backups.

In **Quiz Battle**, the class owner picks an existing quiz for the current topic. Joined classmates get one 90-second attempt each, on their own time. Most correct answers wins, with faster finishes breaking ties. Only the class sees the nickname, score, and time. Apply `scripts/class-pacing.sql` again on existing installations to add the battle tables. The **Try Quiz Battle** button in the demo lets visitors race simulated classmates without an account.

### Review packet photos from a phone

Before deploying the QR handoff, apply `scripts/packet-transfer.sql` to the existing private `CRAMLY_DATABASE_URL` database. Use HTTPS (or localhost in development) and the existing website protection and Firebase settings. No new environment variables are required. Without the tables, local PDF/photo upload and pasted text still work.

On the computer, open a review packet draft and choose **Use phone camera**. Scan the code, take or select up to 12 photos on the phone, and send them back. The phone gets only a write-only upload link, not workspace access. The computer decrypts the photos and reads them locally after the student clicks **Read packet**.

The 15-minute transfer keeps encrypted pages temporarily in PostgreSQL. The computer requests deletion after receiving or canceling, and new transfers sweep expired rows. For installations that need cleanup even with no new transfers, schedule `DELETE FROM packet_transfers WHERE expires_at <= now();` in the database; it also removes the associated pages.

Reapply `scripts/class-pacing.sql` before deploying the owner-only **Usage** report on `/admin`, even if class pacing is already enabled. Usage stores weekly counters, not account identifiers. Weeks start Monday UTC. Active students are estimated from one report per signed-in browser per week, so shared browsers and multiple devices can affect the count. Sign-ups and new class memberships are counted from rollout onward; current memberships include older rows that still exist. There is no historical backfill.

Keep the existing public `VITE_FIREBASE_API_KEY` and `VITE_FIREBASE_PROJECT_ID` available at server runtime so the signup counter can verify recent account creation with Firebase. If verification is unavailable, sign-in still works but that signup is not counted.

Reapply `scripts/class-pacing.sql` in one transaction to enable **Online right now** and **Sign-up emails**. Presence stores the same project-scoped hash of the Firebase account ID used for class pacing, plus its last heartbeat, never the email. It counts each account seen within two minutes once, even across multiple tabs or devices. New heartbeats sweep rows older than five minutes; installations that require cleanup when nobody is online can schedule `DELETE FROM usage_account_presence WHERE last_seen < now() - interval '5 minutes';`. The old tab-presence table is not used or backfilled. The owner-only email list stores the normalized Firebase email and account creation date only for new sign-ups after rollout, with no backfill; the aggregate sign-up counter increments only for newly recorded emails.

**Sign-up email retention and deletion.** The owner-only `GET /api/usage?view=signup-emails` reads the latest 200 entries and a total from `usage_signup_emails` in the private PostgreSQL database. Rows are keyed by trimmed, lowercase email and contain only the email and Firebase account creation timestamp. The 10-minute window for accepting new sign-up reports is not a retention limit. There is no automatic expiry, Firebase account-deletion sync, or delete action in `/admin`. With the deployment owner's approval, a database operator can remove a row with a parameterized `DELETE FROM usage_signup_emails WHERE email = $1` using the normalized email. This does not delete the Firebase account or change aggregate counts. Database backup retention is separate and not defined by this app.

### Hosted AI

Lernvane AI uses FreeModel through the protected `/api/ai` route. Set the server-only `CRAMLY_AI_API_KEY` in the hosting environment and deploy. The default model is `deepseek-v4.1-flash-1017`; optionally set `CRAMLY_AI_MODEL` to another model enabled on your account. Apply `scripts/ai-usage.sql` to the same PostgreSQL database as the Crams wallet before deployment. AI requests fail closed when the usage database is unavailable. Test cloud generation locally with the protected server (`npm run build` followed by `node --env-file=.env.local server/serve.mjs`).

Cloud requests send selected material to FreeModel. Signed-in accounts share their allowance across devices. Guests share one Free allowance. Daily limits reset at midnight UTC. Max has no fixed daily cap. All plans share the monthly UTC token budget (default 1,000,000, configurable with `CRAMLY_AI_MONTHLY_TOKENS`) and are subject to burst limits. Rejected or invalid study results use no daily allowance, though upstream tokens may still count against the shared budget. Local generation creates rule-based flashcards and questions from definitions on this device. Cloud study-set failures return labeled local results without consuming the cloud allowance. Tutor, guides, summaries and essay feedback show an error when Lernvane AI is unavailable. PDF extraction happens locally with PDF.js. Scanned and encrypted PDFs are unsupported.

**AI data flow.** Lernvane sends `model`, `messages` (a fixed system message and a built prompt), and `max_tokens` to `https://freemodel.in/v1/chat/completions` using its server API key. Depending on the tool, prompts can include note text, questions or drafts, recent tutor messages and replies, weak-topic labels, and study-set difficulty. Imported files are read on-device for AI use; submitted text can be sent, not the original files or filenames. Lernvane does not forward the Firebase token, account identifier, name, or email as separate fields, and does not redact identifiers written into the submitted text. Use only material that cannot identify a student.

The AI endpoint does not save or log prompt or answer text. Its PostgreSQL quota records contain a reservation ID, hashed account ID (or shared guest label), tool bucket, timestamp, token count and status, with no automatic purge in the app. Tutor chat and essay feedback in AI Studio are held in memory while the view is open; saved guides, summaries and study sets are workspace data, kept in browser storage until removed and potentially included in backups (see Max cloud history and backups below).

[FreeModel's privacy policy](https://freemodel.in/privacy) says it forwards prompts to a model provider, does not store normal Chat Completions text or train on prompts or replies, may log fragments in provider errors, and keeps per-request usage records for 180 days. It describes account deletion through FreeModel settings, with legal retention exceptions. FreeModel's [terms](https://freemodel.in/terms) describe its gateway role and a minimum age of 16 for a FreeModel account (or higher where required). These public statements do not establish the upstream provider's retention, training, or deletion practices or whether the service is appropriate for identifiable student material; those have not been verified.

In Pro, open or create a note and choose **Scan a page**. Take a photo or choose a JPEG, PNG or WebP (up to 10 MB). Text recognition runs on-device using a self-hosted English model for printed text. Correct the text before creating the set. The photo is never uploaded or saved by Lernvane; generation uses the configured provider and the note’s subject. Local mode needs distinct terms and definitions to produce multiple-choice questions.

Pro requests take precedence over queued Free requests in the **same browser’s** two-request queue, not in the provider’s infrastructure. Provider availability, CORS, quotas and model support are outside Lernvane’s control.

## Public-source configuration

Copy `.env.example` to `.env.local` for local development, or set the same variables in your hosting project before building. Set the three `CRAMLY_*` values only on the server; never prefix passwords, signing secrets or Stripe settings with `VITE_`. Local environment variants, generated runtime configuration, Vercel metadata, private key files and Lernvane exports are ignored.

Google sign-in uses your own `VITE_FIREBASE_*` settings. Build/start generates public runtime configuration for both interfaces from an explicit allowlist; server credentials are never included. Firebase web values are visible to browsers by design, not admin credentials. Never use a service-account key. Without them the React workspace supports guest study, while the classic Google-sign-in-only interface stays locked. `VITE_CRAMLY_HOSTING_SETTINGS_URL` optionally adds your own HTTPS hosting-settings link in the admin dashboard. Rebuild after changing public configuration.

## Accounts and local data

### Demo workspace

`/demo` lets visitors try Lernvane with no account. It sets a signed four-hour `cramly_demo` cookie (the deployment's `CRAMLY_SESSION_SECRET` must be set) and opens `/workspace/?demo` with a sample tenth grader's curriculum, notes, flashcards, quizzes, grades, mistakes and study history, dated relative to today. The demo cookie loads only the workspace bundle: classic pages, admin and every `/api/*` route stay locked, so Lernvane AI, cloud backups and crams need a real account. The demo runs on the Free plan and is view-only: visitors cannot add, edit or delete subjects, notes, flashcards, quizzes, assignments, grades, plans or the curriculum. Practice progress (quiz attempts, flashcard reviews, focus time, theme) is saved in this browser under `cramly:workspace:demo`, separate from guest and account workspaces; **Reset demo** restores the sample data.

#### Secret preview link for agents

Generate a random token with `openssl rand -hex 32` and set it as the server-only `CRAMLY_PREVIEW_TOKEN` on the protected deployment (minimum 32 characters; never use a `VITE_` variable). Share `https://<your-host>/preview#<token>` privately with the agent. Open it in a browser with JavaScript enabled. Use the fragment after `#`, not a query parameter: this keeps the token out of the request URL. The link is a bearer secret, so anyone who has it can use it.

The link opens the sample workspace without signing in. It grants a four-hour browser session with the same permissions as the demo, not access to real accounts, private data, paid services, or `/admin`. To revoke the link and its sessions, remove or rotate `CRAMLY_PREVIEW_TOKEN` and apply the hosting change (redeploy on Vercel). The public `/demo` is unchanged.

Study data is saved on every edit in local storage, namespaced by Firebase UID or a separate guest workspace. Google sign-in alone does not sync study data across devices. The crams wallet is separate: balances, shop unlocks and reward counters are stored on the server and follow the Google account. Configure your own Firebase Authentication project and authorize your deployment domains and localhost. Sign-in failures do not prevent local study.

For the domain transition, keep both `lernvane.krynolux.work` and `cramly.krynolux.work` in Firebase Authentication’s Authorized domains while both sites are in use. Browsers keep local workspaces separate by hostname. To move a local workspace, use **Settings → Backup workspace** on the old site and **Settings → Restore backup** on the new one.

Classic `cramly:v1` data is never removed. Settings can copy saved classic decks into the first subject. Repeating an import skips material already copied; if the Free card limit leaves cards behind, make room and import again. Access codes and AI settings remain browser-level. Backups contain study data, **not keys or access credentials**. Clearing browser data removes work and local code grants; signing in with the same Google account restores paid access, not a local workspace. Cloud AI quotas are enforced by the server.

**Max cloud history and backups.** Open **Cloud history & backups** in the Max workspace to save a version or opt this account and device into automatic backups. Only study fields are sent. The same signed-in Max account can browse all saved versions and the combined quiz/focus history, restore a version with confirmation, or erase its cloud archive. No count or retention cap; each version is limited to 4 MiB to fit serverless transport. Oversized workspaces can still use the local file backup. Restoring replaces only the current device’s workspace; it never merges edits, grants crams or restores subscriptions. Devices with automatic backups enabled may create new versions after erasure.

Deploy: apply `scripts/cloud-history.sql` in each environment’s existing private `CRAMLY_DATABASE_URL` database. Do not use production for tests; CI uses a disposable PostgreSQL schema.

Focus timers are saved in the current workspace on this device. Returning after a timer ends logs study minutes on the day it finished. Only a start recorded by the wallet server can earn crams; a recovered timer counts against the UTC cap on the day the server receives the claim. Backups include completed study sessions, not active timers or wallet claims.

Pro’s **Open focus room** button puts the selected subject, countdown and timer control on a distraction-free screen. It uses the timer already on the Focus page; entering or leaving the room never starts, pauses or resets it.

### Spotify in the focus room

Pro students who confirm they are 13 or older can connect Spotify Premium in the focus room, play their own playlists there, and optionally have music play during focus time and pause on breaks. Sign-in uses Spotify's PKCE flow in the browser, so there is no client secret and no server route. Tokens stay in memory only and are cleared on reload or **Disconnect Spotify**.

1. Create an app at https://developer.spotify.com/dashboard with the **Web API** and **Web Playback SDK** APIs.
2. Add the redirect URIs `https://lernvane.krynolux.work/workspace/spotify-callback.html` and, for local testing, `http://127.0.0.1:5173/workspace/spotify-callback.html`.
3. Set `VITE_SPOTIFY_CLIENT_ID` to the app's Client ID and rebuild. Spotify is hidden while it is unset.

Until Spotify grants extended quota, only the (up to 5) accounts listed under the app's User Management can connect. Spotify's Web Playback SDK does not run in mobile browsers.

## Install Lernvane as a web app

Open your HTTPS Lernvane site in a browser, rather than a messaging app's embedded browser:

- **Android Chrome:** open the three-dot menu, choose **Add to Home screen**, then **Install**. Some Chrome versions show **Install app** directly.
- **iPhone Safari:** open **Share**, choose **Add to Home Screen**, keep **Open as Web App** enabled if shown, then tap **Add**.

Launch Lernvane from its new icon. The installed app opens the study workspace in its own window, and the website/admin passwords still apply. Sign in again if prompted. Study data stays on the device unless you explicitly use Max cloud backups.

The manifest and icons are available before sign-in; study pages, scripts, runtime configuration, and admin tools remain protected. No service worker is registered and no private pages are cached for offline use; an internet connection is required to load the app.

## Billing and preview

Plans uses Stripe-hosted Checkout for **Pro ($5.99/month)** and **Max ($11.99/month)**. Both use the same Google account across devices. Max includes Pro, removes Lernvane's daily AI caps, doubles earned crams, and opens the black-and-gold Max desk. Provider limits still apply. Pro access codes remain independent of Stripe and do not grant Max. Owners can optionally issue separate Max access codes as described below.

1. In Stripe, create a Lernvane Pro product with a fixed, licensed US $5.99 recurring monthly price. Enable payment method updates and subscription cancellation in a customer portal configuration.
2. In Vercel, set server-only `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID`. Set `STRIPE_PORTAL_CONFIGURATION_ID` for a dedicated portal, or configure the account’s default portal. The key, price and portal must be in the same Stripe account and mode. Use test mode in preview, live mode only in production. Firebase project settings must be configured for Google sign-in.
3. Redeploy. Without billing configuration the subscription button stays disabled and code redemption still works. In a test-mode deployment, check Subscribe → Checkout → Plans, reload, sign in from a second browser, and use Cancel subscription in Plans to turn off renewal. Access remains available through the paid period.

For Max, create a second product with a fixed, licensed US $11.99 monthly price. Set server-only `STRIPE_MAX_PRICE_ID` and allow the two prices in the portal's subscription update settings. Existing subscribers switch plans in the portal rather than buying twice. Without a Max price, Pro billing and codes still work.

The server verifies Firebase ID tokens and matches a project-scoped account hash in Stripe customer metadata. Stripe is the source of truth: on sign-in, focus and periodic refresh, the server reads the subscription directly; no webhook endpoint or separate billing database is needed. Active subscriptions unlock through the paid period; overdue, paused and canceled subscriptions do not. The return URL itself never grants access.

**Owner-issued Max access codes (optional).** Apply [`scripts/max-access-codes.sql`](scripts/max-access-codes.sql) to the same PostgreSQL database as the admin audit log, then set the server-only `CRAMLY_MAX_CODES_ENABLED=true`. Leave it unset until the migration is applied and verified on staging. In `/admin` → Create unlock codes, select Max. Share the code privately and retain the revocation ID. Max codes are single-use, must be redeemed before their activation deadline, and grant time-limited Max to the signed-in account across devices. Revoke a code by its ID in the admin panel to invalidate an unused code or end the grant immediately on the server. Max codes do not start, modify, or cancel a Stripe subscription. Legacy Pro codes keep their existing behavior. The database stores a code digest, not the raw code. Turning off the flag hides the controls and suspends code-based Max access without affecting Stripe.

Billing is limited to 20 Stripe-backed requests per signed-in account per minute per server instance. For a distributed limit, configure a hosting firewall rule for `/api/billing`.

Max members can send one priority support request at a time and read the owner's reply in their Max desk. Owners can answer pending requests under **Max priority support** in the admin dashboard. Apply `scripts/max-support.sql` to the same database as the crams wallet. Each account retains only its latest request and response.

### Max study groups

In Max, open **Study groups** to create a private group or enter an owner's invite code. Every member needs Max. Share a snapshot of up to 50 subject flashcards at a time; only card fronts and backs leave your workspace. Friends can reveal answers and submit a group quiz generated from the deck. The scoreboard keeps each member's first score; it does not award crams.

Apply `scripts/study-groups.sql` to the same private Postgres database configured by `CRAMLY_DATABASE_URL` in each environment before enabling the panel. The schema is additive and can be reapplied safely. Test with `CRAMLY_TEST_DATABASE_URL` pointing to a disposable database.

### Crams wallet and one-time top-ups

In the workspace, open **Crams** and sign in with Google. After answering every practice question, solve an optional bonus question to earn 5 crams (once per distinct quiz, first 3 per UTC day). Practice scores stay on your device: a local score alone never earns currency. The server issues and grades the single-use bonus question, enforces daily caps, and checks elapsed focus time. Finishing a focus timer earns 1 cram per minute (up to 60 minutes/day). Continuing a streak earns another 5 once per day. Verified Max subscribers earn twice these amounts, not double purchased top-ups. Rewards aren’t backfilled from local backups or guest activity.

Forest and Lilac themes cost 80 crams each. A 30-cram freeze bridges one missed study day; only one can be equipped. Previously purchased study results can still be recovered from the wallet.

1. Provision a private PostgreSQL database (e.g. [Neon on Vercel](https://vercel.com/marketplace/neon)). Apply `scripts/crams.sql` through the SQL console or `psql "$CRAMLY_DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/crams.sql`. Add the database’s **pooled, TLS-enabled** connection string as server-only `CRAMLY_DATABASE_URL` in Vercel. Use separate databases and Stripe modes for preview and production. For local integration tests, set `CRAMLY_TEST_DATABASE_URL` to a disposable database where the test role can create schemas.
2. In [Stripe Workbench](https://dashboard.stripe.com/workbench/webhooks), use `https://lernvane.krynolux.work/api/crams-webhook` for a new production event destination. Keep any existing live destination on the old domain working until delivery to the new URL has been verified. Subscribe to `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Set the destination’s signing secret as server-only `STRIPE_CRAMS_WEBHOOK_SECRET` alongside the existing `STRIPE_SECRET_KEY`. Use the test deployment’s own reachable endpoint for test-mode events; do not expose a protected preview or mix production credentials into it. For local testing, Stripe CLI can forward the two event types to the protected Node server’s webhook route.
3. Redeploy with server-only `CRAMLY_TOPUPS_ENABLED=false` (also the default). Verify wallet earning and spending with a dedicated Google test account. The database is required for the wallet; staging Stripe credentials does **not** enable new top-ups. Signed webhook fulfillment and authenticated returns still work for already-paid orders with checkout disabled. Pro subscriptions and admin codes are unaffected.
4. On a separate test-mode deployment, set `CRAMLY_TOPUPS_ENABLED=true`, buy each pack, cancel a Checkout, resend a completed webhook, and sign in from another browser. The signed webhook credits the order even if the student closes Checkout; the return also looks up the session on Stripe. Both verify the original account, amount and currency, and share the same database receipt. Replays cannot mint more crams. After launch approval, set the flag to exactly `true` in production and redeploy; to pause new purchases, set it back to `false` and redeploy. Packs are one-time USD payments (500 for $1.99 or 1,500 for $4.99); no Stripe price IDs are needed. Monitor failed webhook deliveries; refunds and disputes require support review.

For preview only, set `VITE_ENABLE_PRO_PREVIEW=true` when building/serving. Plans then offers an explicit free Pro preview, clearly distinguished from a paid subscription. Ordinary production builds disable it.

### Max capture

Max can scan up to 50 ordered page photos or one chapter PDF locally (including OCR for image-only pages), record a lecture, or make notes from a public YouTube lesson. Students review the notes before saving or generating practice. Live browser transcription, where supported, and pasted transcripts do not require hosted capture.

For hosted audio and video analysis, apply `scripts/max-capture.sql` to the database in `CRAMLY_DATABASE_URL`, set the server-only `CRAMLY_CAPTURE_GEMINI_KEY` to a Gemini API key and redeploy. Do not prefix it with `VITE_`. The endpoint checks the Max entitlement before reading media. Each verified account gets four hosted attempts per UTC day; each is capped at 128,000 input tokens and 4,096 output tokens. The quota table stores only the account hash, date and attempt count. Hosted capture sends the chosen link or audio to Gemini; Lernvane does not store these inputs server-side.
