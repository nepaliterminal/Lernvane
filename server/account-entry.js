import { recordTrialVisit } from "../docs/trial-link.js";
export function accountEntry(nonce, env, promo, signup = false) {
  const config = JSON.stringify({
    apiKey: env.VITE_FIREBASE_API_KEY || "",
    projectId: env.VITE_FIREBASE_PROJECT_ID || "",
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "",
    appId: env.VITE_FIREBASE_APP_ID || "",
  }).replaceAll("<", "\\u003c");
  return `<section aria-labelledby="entry-title">
    <h1 id="entry-title">${signup ? "Create your Lernvane account" : "Log in to Lernvane"}</h1>
    ${promo ? "<h2>Try Pro or Max free for 7 days</h2><p>Sign in to choose your first subscription. Then $5.99/month for Pro or $11.99/month for Max. Card required. Cancel before the trial ends to avoid a charge.</p>" : ""}
    <form id="credentials">
      <label for="email">Email address</label><input id="email" type="email" name="email" autocomplete="username" required>
      <label for="password">Password</label><input id="password" name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" required>
      <button id="submit" disabled>${signup ? "Create account" : "Log in"}</button>
    </form>
    <button id="reset" type="button" class="secondary" disabled${signup ? " hidden" : ""}>Forgot password?</button>
    <button id="google" type="button" class="secondary" disabled>Continue with Google</button>
    <button id="switch-mode" type="button" class="secondary" disabled>${signup ? "Already have an account? Log in" : "Create an account"}</button>
    <p id="error" role="status" aria-live="polite">Loading sign-in…</p>
  </section>
  <script type="module" nonce="${nonce}">
    ${promo ? "(" + recordTrialVisit.toString() + ")();" : ""}
    const byId = id => document.getElementById(id);
    const form = byId("credentials"), email = byId("email"), password = byId("password");
    const status = byId("error"), reset = byId("reset"), toggle = byId("switch-mode");
    const buttons = document.querySelectorAll("button");
    let signup = ${signup}, busy = false;
    function lock(value) {
      busy = value;
      buttons.forEach(button => button.disabled = value);
    }
    try {
      const config = ${config};
      if (!config.apiKey || !config.projectId || !config.authDomain) throw Error();
      const [app, sdk] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js")
      ]);
      const auth = sdk.getAuth(app.initializeApp(config));
      const provider = new sdk.GoogleAuthProvider();
      provider.setCustomParameters({prompt:"select_account"});
      const messages = {
        "auth/invalid-credential":"Check your email address and password and try again.",
        "auth/wrong-password":"Check your email address and password and try again.",
        "auth/user-not-found":"Check your email address and password and try again.",
        "auth/email-already-in-use":"Try logging in, resetting your password, or continuing with Google.",
        "auth/weak-password":"Choose a stronger password and try again.",
        "auth/password-does-not-meet-requirements":"Choose a longer password with uppercase and lowercase letters, a number, and a symbol.",
        "auth/operation-not-allowed":"Email sign-in is unavailable. You can continue with Google.",
        "auth/too-many-requests":"Too many attempts. Try again later.",
        "auth/popup-closed-by-user":"Google sign-in canceled.",
        "auth/popup-blocked":"Allow the Google popup and try again."
      };
      async function enter(getCredential) {
        if (busy) return;
        lock(true);
        status.textContent = "Signing in…";
        try {
          const credential = await getCredential();
          const idToken = await credential.user.getIdToken();
          const response = await fetch("/api/security", {
            method:"POST", headers:{"Content-Type":"application/json"},
            body:JSON.stringify({action:"site-login", idToken})
          });
          if (!response.ok) throw Error();
          if (sdk.getAdditionalUserInfo(credential)?.isNewUser) {
            void fetch("/api/usage?event=signups", {
              method:"POST", headers:{Authorization:"Bearer " + idToken}, keepalive:true
            }).catch(() => {});
          }
          location.reload();
        } catch (error) {
          status.textContent = messages[error.code] || "Could not sign in. Try again.";
          lock(false);
        }
      }
      toggle.onclick = () => {
        signup = !signup;
        byId("entry-title").textContent = signup ? "Create your Lernvane account" : "Log in to Lernvane";
        byId("submit").textContent = signup ? "Create account" : "Log in";
        toggle.textContent = signup ? "Already have an account? Log in" : "Create an account";
        password.autocomplete = signup ? "new-password" : "current-password";
        password.value = "";
        reset.hidden = signup;
        status.textContent = "";
        email.focus();
      };
      form.onsubmit = event => {
        event.preventDefault();
        enter(() => signup ? sdk.createUserWithEmailAndPassword(auth,email.value.trim(),password.value)
                           : sdk.signInWithEmailAndPassword(auth,email.value.trim(),password.value));
      };
      byId("google").onclick = () => enter(() => sdk.signInWithPopup(auth,provider));
      reset.onclick = async () => {
        if (!email.reportValidity()) return;
        lock(true);
        try {
          await sdk.sendPasswordResetEmail(auth,email.value.trim());
          status.textContent = "If this email has an account, check your inbox for a reset link.";
        } catch (error) {
          status.textContent = error.code === "auth/user-not-found" ? "If this email has an account, check your inbox for a reset link." : "Could not send a reset link. Try again later.";
        } finally { lock(false); }
      };
      lock(false);
      status.textContent = "";
    } catch { status.textContent = "Sign-in is unavailable. Reload to try again."; }
  </script>`;
}
