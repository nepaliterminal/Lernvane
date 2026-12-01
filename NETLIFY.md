# Deploy Lernvane on Netlify Free

**Keep the repository private.** Netlify Free does not include organization-owned private Git repositories or extra private-repo Git contributors. This repository is user-owned; a manual CLI deploy does not require granting Netlify Git access. Use manual deploys for this migration: no automatic PR builds, paid seats or add-ons. Check the team’s [plan and credit limits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) before deploying. Serving private assets uses function compute as well as bandwidth. Free traffic can pause if the team exhausts its credits.

## 1. Create a test deployment, not a new production release

1. In [Netlify](https://app.netlify.com/), select the **Free** team and create an empty project; do not link Git, attach the live domain, or enable paid features. Use a separate staging project with **only test credentials**. A Netlify subdomain is a different browser origin: local notes and sessions will not appear there.
2. Set project environment variables in **Project configuration → Environment variables**. Use the host’s secure settings, not a committed file, CLI argument, chat message or build log:

   | Settings | Where needed |
   | --- | --- |
   | `CRAMLY_ADMIN_PASSWORD`; stable `CRAMLY_SESSION_SECRET` | Functions. Use separate values for staging; production must reuse the originals to preserve sessions and codes. |
   | Existing public `VITE_FIREBASE_*` values; optional `VITE_CRAMLY_HOSTING_SETTINGS_URL` | Build. `VITE_FIREBASE_PROJECT_ID` is also required at function runtime. Authorize the staging hostname in the **test** Firebase project's Authentication → Settings → Authorized domains. |
   | `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_MAX_PRICE_ID`, optional `STRIPE_PORTAL_CONFIGURATION_ID` | Functions; key, prices and portal must belong to the same account and mode. Only test mode on staging. |
   | `CRAMLY_DATABASE_URL`, `STRIPE_CRAMS_WEBHOOK_SECRET`, `CRAMLY_TOPUPS_ENABLED`, optional `CRAMLY_CAPTURE_GEMINI_KEY` | Functions. Use a disposable test DB with the release schemas. Use an endpoint-specific test webhook secret. Leave top-ups off except for the deliberate test below. |

   Never use a `VITE_` prefix for private settings. Leave `VITE_ENABLE_PRO_PREVIEW` unset. Redeploy after changing environment variables.
3. From a clean checkout of the reviewed release commit, use Node 22, `npm ci`, then a signed-in [Netlify CLI](https://docs.netlify.com/api-and-cli-guides/cli-guides/get-started-with-cli/). Run `netlify link --id <staging-project-id>`, then `netlify deploy --prod --context production` **only on the staging project**. This gives staging a stable HTTPS hostname for Firebase and the test webhook. Do not drag and drop, set `--dir docs`, or deploy without the build.

Netlify reads `netlify.toml`. It runs `npm run build`, publishes only `netlify/public`, and packages `docs/**` inside the catch-all Node Function. That function checks the same password gate as the local server before dispatching files or APIs. Without the function, no workspace, assets or APIs are served. The required runtime is Node 22+. The 4 MiB upload limit fits the [function payload limit](https://docs.netlify.com/build/functions/configuration/); hosted capture limits its Gemini request to 45 seconds on Netlify.

## 2. Check the staging URL before touching DNS

- In a fresh browser, verify the visitor and owner gates, blocked workspace assets and public install icons. Sign in as visitor: `/` shows the workspace and `/index.html` shows classic. Follow the [owner setup](README.md#google-accounts-and-owner-dashboard), then verify that `/admin` requires the allowlisted Google account, password and authenticator code. Verify owner sign-in, sign-out, audit history and code redemption. Private responses must be `no-store`.
- Sign in with a dedicated Google test account. In **Stripe test mode**, complete Pro and Max checkout, cancel a checkout and open the portal. Confirm returned and reloaded entitlements; a return URL alone must not grant a plan.
- Point a **test** Stripe event destination at `https://<staging-host>/api/crams-webhook` for both checkout completion events listed in the [wallet guide](README.md#crams-wallet-and-one-time-top-ups). Enable top-ups on staging, redeploy, buy a test pack, redeliver the event and verify the pack is credited once. Check wallet balance after closing and reopening the browser. Do not make a live charge to test hosting.
- Check a Max backup/restore, study group, support request and small capture with test accounts. Record any unconfigured optional services explicitly. Never run these checks against production data.

## 3. Cut over only with the owner's approval

1. Record the current DNS record, TTL, last working deploy, production variable **names**, and Stripe destination ID. Do not delete the old project. Confirm staging and the release checks are green. Set up a separate Netlify **production** project on Free with the existing secrets, same Firebase project, and same pooled TLS database. No data copy or new database is part of this host move; make sure the combined release’s schema prerequisites are already present. Keep paid top-ups disabled until approved.
2. With approval, pause Vercel's automatic Git deployments **before** merging the held release to main. Deploy the exact checked main commit to the Netlify production project, with production environment settings. Leave DNS unchanged until the new host is verified.
3. Add `lernvane.krynolux.work` in Netlify domain management and follow its displayed DNS target for that subdomain (no nameserver change). Confirm Firebase authorizes the new domain and keeps `cramly.krynolux.work` authorized while it is still in use. Confirm TLS is active and the configured Stripe destination still reaches its webhook endpoint with the matching signing secret. Verify the password gates, workspace, existing entitlements and database reads; monitor function errors, billing and webhook deliveries. Keep test-mode credentials out of production.
4. If staging fails, stop before cutover. After cutover, restore a known-good Netlify deploy in **Deploys** and its matching configuration, or serve maintenance with checkout off while fixing the first release. Reverting DNS requires owner approval and a host that permits commercial use; Vercel Hobby is not a commercial rollback target. Retire the old deployment only after sign-off.
