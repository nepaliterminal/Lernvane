import { handleTrialCampaign } from "./trial-campaign.js";
import { readFile, stat } from "node:fs/promises";
import { extname, relative, resolve } from "node:path";
import { protect } from "./gate.js";
import { handleSecurity, privateHeaders, uncachedHeaders } from "./security.js";
import { publicSeoAsset } from "./seo.js";
import { handleBilling } from "./billing.js";
import { handleCapture } from "./max-capture.js";
import { handleCloudHistory } from "./cloud-history.js";
import { handleCrams, handleCramsWebhook } from "./crams.js";
import { handleStudyGroups } from "./study-groups.js";
import { handleClassPacing } from "./class-pacing.js";
import { handleQuizBattle } from "./quiz-battle.js";
import { handleSupport } from "./max-support.js";
import { handleAI } from "./ai.js";
import { handleUsage } from "./usage.js";
import { handlePacketTransfer, handlePacketUpload } from "./packet-transfer.js";

const api = new Map([
  ["/api/trial-campaign", handleTrialCampaign],
  ["/api/ai", handleAI],
  ["/api/billing", handleBilling],
  ["/api/cloud-history", handleCloudHistory],
  ["/api/crams", handleCrams],
  ["/api/crams-webhook", handleCramsWebhook],
  ["/api/study-groups", handleStudyGroups],
  ["/api/class-pacing", handleClassPacing],
  ["/api/quiz-battle", handleQuizBattle],
  ["/api/usage", handleUsage],
  ["/api/packet-transfer", handlePacketTransfer],
  ["/api/packet-upload", handlePacketUpload],
]);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};
const notFound = () =>
  new Response("Not found.", { status: 404, headers: privateHeaders() });

export async function serveApplication(
  request,
  { root, env = process.env, clientIp, captureTimeoutMs, fetchAsset },
) {
  const gate = await protect(request, env);
  if (gate) return gate;

  let { pathname } = new URL(request.url);
  if (pathname === "/api/security")
    return handleSecurity(request, env, clientIp);
  if (pathname === "/api/max-capture")
    return handleCapture(request, env, { timeoutMs: captureTimeoutMs });
  if (pathname === "/api/max-support")
    return handleSupport(request, env, { clientIp });
  if (api.has(pathname)) return api.get(pathname)(request, env);
  if (!["GET", "HEAD"].includes(request.method))
    return new Response("Method not allowed.", {
      status: 405,
      headers: privateHeaders({ Allow: "GET, HEAD" }),
    });
  const seoAsset = publicSeoAsset(pathname);
  if (seoAsset) pathname = seoAsset;
  const headersForAsset = seoAsset ? uncachedHeaders : privateHeaders;
  if (["/", "/admin", "/admin/"].includes(pathname))
    pathname = "/workspace/index.html";
  if (pathname.endsWith("/")) pathname += "index.html";
  if (fetchAsset) {
    const asset = await fetchAsset(pathname, request.method);
    const assetHeaders = asset.ok ? headersForAsset : privateHeaders;
    return new Response(request.method === "HEAD" ? null : asset.body, {
      status: asset.status,
      headers: assetHeaders({
        "Content-Type":
          asset.headers.get("Content-Type") || "application/octet-stream",
      }),
    });
  }
  try {
    const file = resolve(root, "." + decodeURIComponent(pathname));
    if (relative(root, file).startsWith("..") || !(await stat(file)).isFile())
      return notFound();
    return new Response(
      request.method === "HEAD" ? null : await readFile(file),
      {
        headers: headersForAsset({
          "Content-Type": types[extname(file)] || "application/octet-stream",
        }),
      },
    );
  } catch {
    return notFound();
  }
}
