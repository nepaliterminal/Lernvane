// Both actions use the same Google identity so returning students retain their billing account.
export function accountEntry(nonce, env) {
  const config = JSON.stringify({
    apiKey: env.VITE_FIREBASE_API_KEY || "",
    projectId: env.VITE_FIREBASE_PROJECT_ID || "",
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "",
    appId: env.VITE_FIREBASE_APP_ID || "",
  }).replaceAll("<", "\\u003c");
  return `<section aria-labelledby="entry-title">
    <h1 id="entry-title">Welcome to Cramly</h1>
    <p>Use your Google account to study with Cramly.</p>
    <button id="login" disabled>Log in with Google</button>
    <button id="signup" class="secondary" disabled>Create an account with Google</button>
    <p id="error" role="status">Loading Google sign-in…</p>
  </section>
  <script type="module" nonce="${nonce}">
    const status = document.getElementById("error");
    const buttons = [...document.querySelectorAll("button")];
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
      for (const button of buttons) {
        button.disabled = false;
        button.addEventListener("click", async () => {
          buttons.forEach(b => b.disabled = true);
          status.textContent = "Waiting for Google…";
          try {
            const result = await sdk.signInWithPopup(auth, provider);
            const response = await fetch("/api/security", {
              method:"POST", headers:{"Content-Type":"application/json"},
              body:JSON.stringify({action:"site-login", idToken:await result.user.getIdToken()})
            });
            if (!response.ok) throw Error((await response.json()).error);
            location.reload();
          } catch (error) {
            status.textContent = error.code === "auth/popup-closed-by-user" ? "Sign-in canceled." :
              error.code === "auth/popup-blocked" ? "Allow the Google popup and try again." :
              "Could not sign in. Try again in a moment.";
            buttons.forEach(b => b.disabled = false);
          }
        });
      }
      status.textContent = "";
    } catch { status.textContent = "Google sign-in is unavailable. Reload to try again."; }
  </script>`;
}
