import { randomBytes } from "node:crypto";
import { packetPageBytes, packetPhonePages } from "./packet-transfer.js";
import { privateHeaders } from "./security.js";

export function packetUploadPage() {
  const nonce = randomBytes(16).toString("base64url");
  return new Response(
    `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Send review packet photos · Lernvane</title>
<style nonce="${nonce}">
*{box-sizing:border-box}
body{margin:0;padding:24px;background:#f3eee3;color:#312e28;font:16px/1.5 system-ui,sans-serif}
main{max-width:480px;margin:6vh auto 0;padding:24px;border:1px solid #ded8cc;border-radius:18px;background:#fffcf5}
h1{font:32px/1.15 Georgia,serif;margin:14px 0}
.brand{font-weight:700;color:#65412e}
button,label{font:inherit}
button{border:0;border-radius:10px;background:#8e402b;color:white;padding:11px 16px;min-height:44px}
button:disabled{opacity:.55}
input{display:block;margin:8px 0;max-width:100%;font:inherit}
li{margin:8px 0;overflow-wrap:anywhere}
li button{margin-left:8px;background:#5f554c}
#error{color:#982c20}
small{display:block;color:#60574e}
</style>
<main>
  <div class="brand">Lernvane.</div>
  <h1>Send review packet photos</h1>
  <p>Take each page in reading order, then send the photos to the computer that showed this QR code.</p>
  <div id="controls" data-pages="${packetPhonePages}" data-bytes="${packetPageBytes}" hidden>
    <label>Take a page photo <input id="camera" type="file" accept="image/*" capture="environment"></label>
    <label>Or choose existing photos <input id="library" type="file" accept="image/*" multiple></label>
    <ol id="pages" aria-label="Photos in reading order"></ol>
    <button id="send" type="button" disabled>Send photos to computer</button>
    <small>Up to ${packetPhonePages} pages. Photos are encrypted during the transfer. No sign-in needed.</small>
  </div>
  <p id="status" role="status">Checking your upload link…</p>
  <p id="error" role="alert"></p>
  <noscript>This upload requires JavaScript. You can still choose files on your computer.</noscript>
</main>
<script type="module" src="/workspace/packet-phone.js"></script>
</html>`,
    {
      headers: privateHeaders({
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'nonce-${nonce}'; img-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
        "X-Robots-Tag": "noindex, nofollow",
      }),
    },
  );
}
