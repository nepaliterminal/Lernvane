import { evening, eveningStyle } from "./sunset.js";
import { accountEntry, adminEntry } from "./account-entry.js";
import { homePage } from "./home-page.js";
import { packetUploadPage } from "./packet-upload-page.js";
import { publicSeoAsset, siteUrl } from "./seo.js";
import { randomBytes } from "node:crypto";
import {
  configuration,
  cookie,
  previewToken,
  privateHeaders,
  sameSecret,
  uncachedHeaders,
  sessions,
  signToken,
} from "./security.js";

const installAssets = new Set([
  "/workspace/manifest.webmanifest",
  "/workspace/icon.svg",
  "/workspace/icon-192.png",
  "/workspace/icon-512.png",
  "/workspace/icon-maskable.png",
  "/workspace/apple-touch-icon.png",
  // Spotify redirects here cross-site, so the Strict session cookie is absent.
  // The page is static and only relays the sign-in code to the open tab.
  "/workspace/spotify-callback.html",
]);

const demoHours = 4;
const demoWorkspace = "/workspace/?demo";
// Demo visitors may load the workspace bundle only: no classic pages, admin or APIs.
const demoAsset = (path) =>
  /^\/workspace\/[A-Za-z0-9._/-]*$/.test(path) && !path.includes("..");
const demoApiMessage =
  "The demo runs only on this device. Create a free Lernvane account to use Lernvane AI, cloud backups and the crams wallet.";

async function startDemo(request, env) {
  const url = new URL(request.url);
  const view = url.searchParams.get("view");
  // A direct workspace visit gets one bootstrap attempt. With cookies blocked,
  // fall back to the sign-in page instead of repeatedly refreshing the demo.
  const base = url.pathname === "/workspace/" ? demoWorkspace + "=ready" : demoWorkspace;
  const destination = view && /^[a-z-]{1,40}$/.test(view)
    ? base + "&amp;view=" + view
    : base;
  const token = await signToken(
    "demo",
    { demo: true },
    Date.now() + demoHours * 3600000,
    env,
  );
  // A cross-site link does not send Strict cookies on redirects, so continue
  // from this same-site page once the demo cookie is stored.
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=${destination}"><title>Lernvane demo</title><a href="${destination}">Open the Lernvane demo workspace</a></html>`,
    {
      headers: privateHeaders({
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        "Set-Cookie": cookie(request, "demo", token, demoHours * 3600),
      }),
    },
  );
}

async function openPreview(request, url, env) {
  const secret = previewToken(env);
  if (!secret)
    return new Response("Not found.", { status: 404, headers: privateHeaders() });
  if (request.method === "POST") {
    const authorization = request.headers.get("authorization");
    let supplied;
    try {
      if (authorization?.startsWith("Bearer "))
        supplied = decodeURIComponent(authorization.slice(7));
    } catch {
      supplied = null;
    }
    if (
      request.headers.get("origin") !== url.origin ||
      !sameSecret(supplied, secret)
    )
      return new Response(null, { status: 401, headers: privateHeaders() });
    const token = await signToken(
      "preview",
      { demo: true },
      Date.now() + demoHours * 3600000,
      env,
    );
    return new Response(null, {
      status: 204,
      headers: privateHeaders({
        "Set-Cookie": cookie(request, "demo", token, demoHours * 3600),
      }),
    });
  }
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, {
      status: 405,
      headers: privateHeaders({ Allow: "GET, HEAD, POST" }),
    });

  const nonce = randomBytes(18).toString("base64");
  // Fragments stay out of request URLs; the same-origin exchange sets the Strict cookie.
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Lernvane preview</title><main><h1>Lernvane preview</h1><p id="status" role="status">Opening the sample workspace…</p><noscript>Enable JavaScript to use the preview link.</noscript></main>
<script nonce="${nonce}">
(async () => {
  const token = location.hash.slice(1);
  history.replaceState(null, "", "/preview");
  try {
    if (token) {
      const response = await fetch("/preview", {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
        referrerPolicy: "same-origin",
        mode: "same-origin",
        redirect: "error",
      });
      if (response.ok) {
        location.replace("${demoWorkspace}");
        return;
      }
    }
  } catch {}
  document.getElementById("status").textContent = "This preview link is unavailable. Ask the sender for a current link.";
})();
</script></html>`;
  return new Response(request.method === "HEAD" ? null : html, {
    headers: privateHeaders({
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }),
  });
}

const mobileAdminStyles = `
@media (max-width: 760px) {
  a { display: inline-flex; align-items: center; min-height: 44px; min-width: 44px }
}
@media (max-width: 760px) and (prefers-color-scheme: dark) {
  :root { color-scheme: dark }
  body { background: #1d211e; color: #efeee4 }
  .card { background: #262c27; border-color: #3a433b; box-shadow: none }
  a { color: #e4a08b }
  p, .eyebrow { color: #afb4a7 }
  input { background: #262c27; color: #efeee4; border-color: #778071 }
  button { background: #e4a08b; color: #25251f; border-color: #e4a08b }
  #error { color: #edafa3 }
  input:focus-visible, button:focus-visible, a:focus-visible { outline-color: #e4a08b }
}`;

export function loginPage(
  admin = false,
  env = process.env,
  promo = false,
  signup = false,
  indexable = false,
) {
  const nonce = randomBytes(18).toString("base64");
  const authHost = /^[a-z0-9.-]+$/i.test(env.VITE_FIREBASE_AUTH_DOMAIN || "")
    ? " https://" + env.VITE_FIREBASE_AUTH_DOMAIN
    : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#191824">
<meta name="application-name" content="Lernvane">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Lernvane">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="manifest" href="/workspace/manifest.webmanifest" crossorigin="use-credentials">
<link rel="apple-touch-icon" href="/workspace/apple-touch-icon.png">
<link rel="icon" href="/workspace/icon.svg" type="image/svg+xml">
${indexable ? `<link rel="canonical" href="${new URL("signin", siteUrl).href}">` : ""}
<title>${admin ? "Admin sign-in" : "Welcome"} · Lernvane</title><style nonce="${nonce}">*{box-sizing:border-box}body{margin:0;background:#f3eee3;color:#312e28;font:16px/1.6 system-ui,sans-serif;min-height:100svh;display:grid;place-items:center;padding:24px}.card{width:100%;max-width:440px;background:#fffcf5;border:1px solid #ded8cc;border-radius:22px;padding:38px;box-shadow:0 18px 70px #594b2710}a{color:#a65035}
.brand{display:inline-flex;align-items:center;gap:9px;color:inherit;font:600 27px/1 Georgia,serif;letter-spacing:-1.2px;text-decoration:none}
.eyebrow{font-size:11px;letter-spacing:2px;color:#897b66;margin-top:32px}h1{font:34px/1.2 Georgia,serif;margin:12px 0}p{color:#746d60}label{display:block;font-size:14px}input,button{font:inherit;width:100%;border:1px solid #d8d1c3;border-radius:10px;padding:12px;margin-top:8px}input{background:#fffdf8}button{background:#a65035;color:white;cursor:pointer;border-color:#a65035;margin-top:20px}button:disabled{opacity:.6}#error{min-height:24px;color:#a23928;font-size:14px}.foot{font-size:12px;margin-top:24px}input:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid #a65035;outline-offset:3px}@media(max-width:440px){.card{padding:28px}}button.secondary{background:transparent;color:inherit;margin-top:8px}.demo-entry{margin-top:24px;padding-top:20px;border-top:1px solid #ded8cc;font-size:14px}.demo-entry a{font-weight:650}${mobileAdminStyles}
${eveningStyle}
body{padding:18px;background:#191824}
.card{padding:26px;overflow:hidden}
.evening{height:112px;margin:-26px -26px 16px}
.brand{font-size:24px}
h1{font-size:28px;margin:14px 0}
input,button{border-color:#5b546b;border-radius:8px;padding:10px}
input{background:#191824;color:inherit;margin:4px 0 12px}
button{color:#21182a;background:#ffba78;border-color:transparent;margin-top:6px;font-weight:600}
button.secondary{border-color:#544d65;font-size:14px}
#reset,#switch-mode{color:#ffbe8c;border:none;min-height:40px;margin-top:2px}
#error{color:#ffb7ad;margin:4px 0;min-height:0}
.demo-entry{border-color:#454055;margin:8px 0 0;padding-top:12px}
@media(max-width:420px),(max-height:720px){body{padding:10px}.card{padding:18px}.evening{height:86px;margin:-18px -18px 12px}}
</style></head><body><main class="card">${evening}
<a class="brand" href="/"><img src="/workspace/icon.svg" width="35" height="35" alt="">Lernvane</a>
${admin ? adminEntry(nonce, env) : accountEntry(nonce, env, promo, signup) + '<p class="demo-entry">Just looking? <a href="/demo">Explore a sample workspace</a> with no account needed.</p>'}</main></body></html>`;
  return new Response(html, {
    headers: (indexable ? uncachedHeaders : privateHeaders)({
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}' https://www.gstatic.com https://apis.google.com; style-src 'nonce-${nonce}'; img-src 'self'; manifest-src 'self'; connect-src 'self' https://*.googleapis.com https://apis.google.com; frame-src 'self' https://accounts.google.com${authHost}; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    }),
  });
}

export async function protect(request, env = process.env) {
  const url = new URL(request.url);
  const read = ["GET", "HEAD"].includes(request.method);
  // The endpoint authenticates and authorizes every action itself.
  if (
    ["/api/security", "/api/crams-webhook", "/api/trial-campaign"].includes(
      url.pathname,
    )
  )
    return null;
  if (!configuration(env).ready) {
    if (url.pathname.startsWith("/api/"))
      return Response.json(
        {
          error:
            "Lernvane website protection is not configured. Please contact the site owner.",
          code: "site_not_configured",
        },
        { status: 503, headers: privateHeaders() },
      );
    return new Response(
      "Lernvane is locked while the owner finishes website protection setup. Please check back shortly.",
      {
        status: 503,
        headers: privateHeaders({
          "Content-Type": "text/plain; charset=utf-8",
        }),
      },
    );
  }
  if (url.pathname === "/preview") return openPreview(request, url, env);
  // A phone gets only the upload UI and a write-only, expiring capability API.
  if (request.method === "GET" && url.pathname === "/packet-upload")
    return packetUploadPage();
  if (
    (request.method === "GET" && url.pathname === "/workspace/packet-phone.js") ||
    (request.method === "POST" && url.pathname === "/api/packet-upload")
  )
    return null;

  // A cross-site return from Stripe does not send the Strict website cookie.
  // This public page exposes no session data; the next navigation is same-site.
  if (url.pathname === "/crams/return" && request.method === "GET") {
    const id = url.searchParams.get("session_id") ?? "";
    const target = /^cs_(?:test_|live_)?[A-Za-z0-9]{1,220}$/.test(id)
      ? "/?crams=" + id
      : "/?crams";
    return new Response(
      `<!doctype html><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=${target}"><title>Return to Lernvane</title><a href="${target}">Continue to your crams wallet</a>`,
      {
        headers: privateHeaders({
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        }),
      },
    );
  }
  if (url.pathname === "/billing/return" && request.method === "GET")
    return new Response(
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="0;url=/?plans"><title>Return to Lernvane</title><a href="/?plans">Continue to Lernvane Plans</a></html>',
      {
        headers: privateHeaders({
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
        }),
      },
    );
  // Installers and crawlers need these assets without a visitor's session.
  if (
    read &&
    (installAssets.has(url.pathname) || publicSeoAsset(url.pathname))
  )
    return null;
  if (
    ["/demo", "/demo/"].includes(url.pathname) &&
    ["GET", "HEAD"].includes(request.method)
  )
    return startDemo(request, env);
  const auth = await sessions(request, env);
  if (
    read && !auth.site && !auth.demo && url.pathname === "/workspace/" &&
    url.searchParams.has("demo") && url.searchParams.get("demo") !== "ready"
  ) {
    return startDemo(request, env);
  }
  const adminPath =
    url.pathname === "/admin" || url.pathname.startsWith("/admin/");
  if (adminPath && !auth.admin) return loginPage(true, env);
  const promo = url.searchParams.get("promo_campaign") === "seven-days-free";
  if (["/signin", "/signin/"].includes(url.pathname) && read)
    return auth.site
      ? new Response(null, {
          status: 303,
          headers: privateHeaders({ Location: url.searchParams.has("sunset") ? "/?sunset" : "/" }),
        })
      : loginPage(
          false,
          env,
          promo,
          url.searchParams.has("signup"),
          url.pathname === "/signin" && !url.search,
        );
  if (!auth.site) {
    // Signed-out visitors see the public homepage; the workspace stays gated.
    // Promo and class-pacing invite links sign in in place to keep their state.
    const invite = url.searchParams.has("class-pacing");
    if (url.pathname === "/" && read && !promo && !invite) return homePage();
    if (auth.demo && !adminPath) {
      if (["GET", "HEAD"].includes(request.method) && demoAsset(url.pathname))
        return null;
      if (url.pathname.startsWith("/api/"))
        return Response.json(
          { error: demoApiMessage, code: "demo_sign_in_required" },
          { status: 401, headers: privateHeaders() },
        );
    }
    if (
      url.pathname === "/" ||
      url.pathname === "/index.html" ||
      url.pathname.endsWith(".html") ||
      ["/workspace", "/workspace/"].includes(url.pathname) ||
      adminPath
    )
      return loginPage(false, env, promo);
    if (url.pathname.startsWith("/api/"))
      return Response.json(
        {
          error:
            "Your Lernvane sign-in expired or is missing. Reload this page to sign in again, then retry. Your saved study work stays on this device.",
          code: "site_sign_in_required",
        },
        { status: 401, headers: privateHeaders() },
      );
    return new Response("Website sign-in required.", {
      status: 401,
      headers: privateHeaders(),
    });
  }
  return null;
}
