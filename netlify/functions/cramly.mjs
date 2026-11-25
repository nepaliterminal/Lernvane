import { resolve } from "node:path";
import { serveApplication } from "../../server/application.js";

export const config = { path: "/*", preferStatic: false };

export default function cramly(request, context) {
  return serveApplication(request, {
    root: resolve(process.env.LAMBDA_TASK_ROOT || process.cwd(), "docs"),
    clientIp: context.ip || "unknown-netlify-client",
    captureTimeoutMs: 45000,
  });
}
