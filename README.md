# Cramly

Cramly turns class notes into flip-through flashcards and a scored multiple-choice quiz. Paste notes, upload a `.txt` or `.md` file, or use the example. The free plan includes 3 sets per day, 3,000 characters per set, and up to 10 flashcards and 10 questions.

## Run it

Node.js 22+ and Python 3 are enough; there are no dependencies to install.

- `npm start` serves the app at <http://localhost:8000>.
- `npm test` runs the unit tests.
- Production is served from the Vercel project **cramly** at <https://cramly.krynolux.work>.

## Set up Google sign-in

1. In the [Firebase console](https://console.firebase.google.com/), create a project on the free Spark plan. Google Analytics is optional; Cramly doesn’t use it.
2. In **Project settings → General → Your apps**, register a Web app (`</>`). Don’t enable Firebase Hosting; the site is on Vercel. Copy the public `firebaseConfig` object from the SDK setup instructions (not a service account key).
3. Open **Authentication → Get started → Sign-in method → Google**, turn it on, select a project support email, and save.
4. In **Authentication → Settings → Authorized domains**, add `cramly.krynolux.work`. Add `localhost` if you want to test the popup with `npm start`; the redirect fallback should be tested on the production domain because the local server does not proxy Firebase.
5. In the same project’s [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), open the Web application OAuth client created for Google sign-in. Add `https://cramly.krynolux.work/__/auth/handler` to **Authorized redirect URIs** and save. If the OAuth app is in Testing, use an allowed test account during setup and publish the OAuth app before opening sign-in to everyone.
6. Put the public Firebase config in `docs/firebase-config.js`, leaving `authDomain` set to `cramly.krynolux.work`. Replace `your-project-id` in `vercel.json` with the Firebase project ID, then deploy. The Vercel rewrite lets the redirect fallback work without relying on third-party browser storage.
7. On the production site, sign in with Google, refresh to check the session persists, and sign out. Also block pop-ups and confirm the Google redirect returns to Cramly.

Until the placeholders are filled in and deployed, Cramly stays on the sign-in screen.

## Generation and privacy

Pollinations is the default AI generator and doesn’t require a user-supplied key. In **Settings**, choose **Local** to keep your notes on this device, or use Google Gemini 2.5 Flash with your own [Gemini API key](https://aistudio.google.com/apikey) (subject to Google’s free-tier limits). Cloud generation sends your notes to the selected provider. The app falls back to local generation if the provider is unavailable or returns unusable content. Local quiz questions use other defined terms from your notes as wrong answers. Questions can have two to four choices; if there’s no suitable wrong answer, Cramly can still make flashcards. The key, usage, and saved decks stay in this browser’s local storage. Don’t use a shared browser to save an API key.

## Pro and payments

Pro costs **$3/month** and includes unlimited sets, 20,000 characters per set, up to 30 cards and 30 questions, saved decks, CSV export for Anki, and printing. The owner verifies each payment and sends the buyer a code; entering it unlocks Pro for 31 days. Payment is not verified by the app. Payment links stay unavailable until code hashes have been configured.

- **Cash App:** Buyers can send [$3 to $absubedi](https://cash.app/$absubedi/3) and include “Cramly Pro + your email” in the payment note. This is a manual payment, not automatic billing.
- **PayPal:** The upgrade dialog gives buyers the owner’s PayPal email and asks them to include “Cramly Pro + your email” in their payment note, so the owner can send a code. This is a manual payment, not automatic billing.
- **Stripe:** Create a $3/month payment link in the Stripe Dashboard, collect the buyer’s email for code delivery, and set `STRIPE_PAYMENT_LINK` in `docs/config.js` to that public URL. Leave it empty to hide checkout. For Stripe payouts, use the Cash App routing and account numbers from **Cash App → Banking**, not the Cash App card (it’s prepaid). Verify that Stripe accepts the payout account before opening checkout. Confirm live subscriptions in Stripe and send a new code after each successful monthly payment. Never put Stripe API keys in this repo. Stripe and PayPal may charge transaction fees even though hosting is free.

### Issue unlock codes

1. In your own private terminal, run `node scripts/make-codes.mjs 20`. Put only the resulting hashes into `PRO_CODE_HASHES` in `docs/config.js`.
2. Keep the matching codes in a private password manager, not in Git, files, or logs. Record which codes you sent so you don’t issue the same code twice.
3. After the hashes are deployed, verify payment in the provider account and share one code privately. Publish new batches as needed; removing a hash prevents future redemption but doesn’t revoke an existing unlock.

This is a static MVP. Google sign-in controls access to the study interface, but does not sync data or separate it by account. Limits, expiry, deck storage, and redeemed-code tracking are browser-local; they can be reset by clearing browser data and bypassed or reused on another device. The app has no webhooks, cross-device licenses, or server-side enforcement.
