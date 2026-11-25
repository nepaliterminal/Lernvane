import { resolve } from "node:path";
import { serveApplication } from "../../server/application.js";
import { readRequestBody } from "../../server/request-body.js";
import { privateHeaders } from "../../server/security.js";

export const config = { path: "/*", preferStatic: false };

export default async function cramly(request, context) {
  const { pathname } = new URL(request.url);
  // Capture authenticates before reading its own bounded audio or JSON stream.
  if (request.body && pathname !== "/api/max-capture") {
    const body = await readRequestBody(pathname, request.body);
    if (!body)
      return new Response("Request too large.", {
        status: 413,
        headers: privateHeaders(),
      });
    request = new Request(request, { body });
  }
  return serveApplication(request, {
    root: resolve(process.env.LAMBDA_TASK_ROOT || process.cwd(), "docs"),
    clientIp: context.ip || "unknown-netlify-client",
    captureTimeoutMs: 45000,
  });
}
