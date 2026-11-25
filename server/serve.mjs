import { createServer } from "node:http";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { privateHeaders } from "./security.js";
import { serveApplication } from "./application.js";
import { BACKUP_REQUEST_BYTES } from "../src/max/cloud-history/snapshot.js";
import { groupBodyLimit } from "./study-groups.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../docs");
const port = Number(process.env.PORT || 4186);
const server = createServer(async (incoming, outgoing) => {
  try {
    const origin =
      (incoming.headers["x-forwarded-proto"] || "http") +
      "://" +
      (incoming.headers["x-forwarded-host"] || incoming.headers.host);
    const url = new URL(incoming.url, origin);
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers))
      if (value)
        headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    // Vercel adds this header only on its own platform. On the Node adapter it
    // is attacker-controlled, so never let it override the socket address.
    headers.delete("x-vercel-forwarded-for");
    headers.set("x-real-ip", incoming.socket.remoteAddress || "local");
    const init = { method: incoming.method, headers };
    if (url.pathname === "/api/max-capture") {
      // Let handleCapture authenticate before consuming the bounded upload.
      if (incoming.method === "POST")
        Object.assign(init, { body: incoming, duplex: "half" });
    } else {
      const chunks = [];
      const limit =
        {
          "/api/crams-webhook": 256 * 1024,
          "/api/study-groups": groupBodyLimit,
          "/api/cloud-history": BACKUP_REQUEST_BYTES,
        }[url.pathname] ?? 8192;
      let bytes = 0;
      for await (const chunk of incoming) {
        bytes += chunk.length;
        if (bytes > limit) {
          outgoing.writeHead(413, privateHeaders());
          outgoing.end("Request too large.");
          return;
        }
        chunks.push(chunk);
      }
      if (!["GET", "HEAD"].includes(incoming.method))
        init.body = Buffer.concat(chunks);
    }
    const request = new Request(url, init);
    const response = await serveApplication(request, {
      root,
      clientIp: incoming.socket.remoteAddress || "local",
    });
    const resultHeaders = Object.fromEntries(response.headers);
    const setCookies = response.headers.getSetCookie();
    if (setCookies.length) resultHeaders["set-cookie"] = setCookies;
    outgoing.writeHead(response.status, resultHeaders);
    outgoing.end(
      incoming.method === "HEAD"
        ? undefined
        : Buffer.from(await response.arrayBuffer()),
    );
  } catch {
    outgoing.writeHead(500, privateHeaders());
    outgoing.end("Something went wrong. Please try again.");
  }
});
server.listen(port, "0.0.0.0", () =>
  console.log("Protected Cramly server ready on port " + server.address().port),
);
