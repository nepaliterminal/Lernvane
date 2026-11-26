import { serveApplication } from "../server/application.js";
import { withRequestDatabase } from "../server/database.js";
import { openWorkerDatabase } from "./database.js";
import { readRequestBody } from "../server/request-body.js";
import { privateHeaders } from "../server/security.js";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.body && url.pathname !== "/api/max-capture") {
      const body = await readRequestBody(url.pathname, request.body);
      if (!body)
        return new Response("Request too large.", {
          status: 413,
          headers: privateHeaders(),
        });
      request = new Request(request, { body });
    }
    return withRequestDatabase(
      env,
      (scopedEnv) =>
        serveApplication(request, {
          env: scopedEnv,
          clientIp:
            request.headers.get("CF-Connecting-IP") || "unknown-worker-client",
          async fetchAsset(path, method) {
            url.pathname = path;
            url.search = "";
            const asset = await env.ASSETS.fetch(new Request(url, { method }));
            return new Response(method === "HEAD" ? null : asset.body, {
              status: asset.status,
              headers: privateHeaders({
                "Content-Type":
                  asset.headers.get("Content-Type") ||
                  "application/octet-stream",
              }),
            });
          },
        }),
      openWorkerDatabase,
    );
  },
};
