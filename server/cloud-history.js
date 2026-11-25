import { requireMax } from "./max.js";
import { privateHeaders } from "./security.js";
import { cloudStore } from "./cloud-store.js";
import {
  studySnapshot,
  BACKUP_REQUEST_BYTES,
  MAX_BACKUP_BYTES,
} from "../src/max/cloud-history/snapshot.js";

const json = (value, status = 200) =>
  Response.json(value, { status, headers: privateHeaders() });
const validId = (id) =>
  typeof id === "string" &&
  /^[1-9]\d{0,18}$/.test(id) &&
  BigInt(id) <= 9223372036854775807n;

export async function handleCloudHistory(
  request,
  env = process.env,
  deps = {},
) {
  const gate = await (deps.requireMax ?? requireMax)(request, env);
  if (gate.response) return gate.response;
  if (!gate.account)
    return json({ error: "Sign in to use cloud history." }, 401);
  const large = () =>
    json(
      {
        error:
          "Cloud backups must be 4 MiB or smaller. Use Settings for a file backup.",
      },
      413,
    );
  if (Number(request.headers.get("content-length")) > BACKUP_REQUEST_BYTES)
    return large();
  let body;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > BACKUP_REQUEST_BYTES) return large();
    body = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== "object") throw Error();
  } catch {
    return json({ error: "Invalid cloud request." }, 400);
  }
  const { account } = gate;
  try {
    const store = deps.store ?? cloudStore(env);
    if (body.action === "epoch")
      return json({
        epoch: await store.epoch(account),
        capturedAt: Date.now(),
      });
    if (body.action === "save") {
      const epoch = request.headers.get("x-archive-epoch");
      if (epoch !== "0" && !validId(epoch))
        return json({ error: "Missing or invalid archive version." }, 400);
      let data;
      try {
        data = studySnapshot(body.workspace);
        if (data.sessions.some((session) => !session.id))
          throw Error("Missing session ID");
      } catch {
        return json(
          { error: "This workspace cannot be backed up: invalid study data." },
          400,
        );
      }
      if (body.workspace.mockExam?.expired === true && !data.mockExam) {
        return json(
          {
            error:
              "The archive clock has not reached this exam’s deadline. Try again after it expires.",
            retryAfterMs: Math.max(
              1,
              body.workspace.mockExam.deadline - Date.now(),
            ),
          },
          409,
        );
      }
      if (Buffer.byteLength(JSON.stringify(data)) > MAX_BACKUP_BYTES)
        return large();
      const timestamp = request.headers.get("x-archive-captured-at");
      if (timestamp !== null && !/^\d{1,13}$/.test(timestamp))
        return json({ error: "Invalid backup capture time." }, 400);
      const capturedAt =
        timestamp === null
          ? null
          : new Date(Math.min(Number(timestamp), Date.now()));
      const result = await store.save(account, data, epoch, capturedAt);
      return result.stale
        ? json(
            {
              error:
                "The archive was cleared during backup. Nothing was uploaded.",
            },
            409,
          )
        : json(result);
    }
    if (
      body.action === "backups" &&
      (body.before == null || validId(body.before))
    )
      return json(await store.backups(account, body.before ?? null));
    if (
      body.action === "history" &&
      (body.before == null ||
        (typeof body.before.day === "string" &&
          /^\d{4}-\d\d-\d\d$/.test(body.before.day) &&
          typeof body.before.key === "string" &&
          /^[a-f0-9]{64}$/.test(body.before.key)))
    )
      return json(await store.history(account, body.before ?? null));
    if (body.action === "restore" && validId(body.id)) {
      const workspace = await store.read(account, body.id);
      return workspace
        ? json({ workspace })
        : json({ error: "Backup not found." }, 404);
    }
    if (body.action === "erase" && body.confirm === true) {
      await store.erase(account);
      return json({ erased: true });
    }
    return json({ error: "Invalid cloud request." }, 400);
  } catch {
    return json(
      {
        error:
          "Cloud storage is unavailable. Your local workspace is unchanged.",
      },
      503,
    );
  }
}
