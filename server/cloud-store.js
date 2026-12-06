import { createHash } from "node:crypto";
import { database } from "./database.js";

export const cloudStore = (env) => postgresCloudStore(database(env));

const hash = (text) => createHash("sha256").update(text).digest("hex");
const PAGE = 20;
const label = (value, size) =>
  value.slice(0, size).replace(/[\uD800-\uDBFF]$/, "");

export function studyEvents(s) {
  const quizzes = new Map(s.quizzes.map((q) => [q.id, label(q.title, 160)]));
  const subjects = new Map(s.subjects.map((q) => [q.id, label(q.name, 100)]));
  const events = s.attempts.map((a) => ({
    key: hash("quiz:" + a.id),
    day: a.date,
    detail: {
      kind: "quiz",
      title: (a.libraryLesson?.title && label(a.libraryLesson.title, 160)) || quizzes.get(a.quiz) || "Previous quiz",
      subject: (a.libraryLesson?.subject && label(a.libraryLesson.subject, 100)) || subjects.get(a.subject) || "General",
      correct: a.correct,
      total: a.total,
    },
  }));
  for (const session of s.sessions) {
    events.push({
      key: hash("focus:" + session.id),
      day: session.date,
      detail: { kind: "focus", minutes: session.minutes },
    });
  }
  return events;
}

export function postgresCloudStore(db) {
  async function change(account, apply) {
    const tx = await db.connect();
    try {
      await tx.query("BEGIN");
      await tx.query(
        "INSERT INTO max_archive_epochs(account) VALUES ($1) ON CONFLICT DO NOTHING",
        [account],
      );
      const { rows } = await tx.query(
        "SELECT epoch FROM max_archive_epochs WHERE account=$1 FOR UPDATE",
        [account],
      );
      const result = await apply(tx, rows[0].epoch);
      await tx.query("COMMIT");
      return result;
    } catch (err) {
      await tx.query("ROLLBACK");
      throw err;
    } finally {
      tx.release();
    }
  }
  return {
    async epoch(account) {
      const { rows } = await db.query(
        "SELECT epoch FROM max_archive_epochs WHERE account=$1",
        [account],
      );
      return rows[0]?.epoch ?? "0";
    },
    async save(account, workspace, epoch, capturedAt = null) {
      const data = JSON.stringify(workspace);
      return change(account, async (tx, current) => {
        if (current !== epoch) return { stale: true };
        const saved = await tx.query(
          "INSERT INTO max_backups(account,digest,workspace,created_at) VALUES ($1,encode(sha256(convert_to($2::jsonb::text,'UTF8')),'hex'),$2::jsonb,COALESCE($3::timestamptz,clock_timestamp())) ON CONFLICT (account,digest) DO NOTHING RETURNING id",
          [account, data, capturedAt],
        );
        if (saved.rowCount) {
          const events = studyEvents(workspace);
          if (events.length)
            await tx.query(
              `INSERT INTO max_study_history(account,event_key,day,detail)
             SELECT $1,key,day,detail FROM jsonb_to_recordset($2::jsonb) AS e(key text,day text,detail jsonb)
             ON CONFLICT (account,event_key) DO NOTHING`,
              [account, JSON.stringify(events)],
            );
        }
        return { created: !!saved.rowCount };
      });
    },
    async backups(account, before) {
      const { rows } = await db.query(
        `SELECT id,created_at AS "createdAt",jsonb_array_length(workspace->'notes') AS notes,
           jsonb_array_length(workspace->'cards') AS cards FROM max_backups
           WHERE account=$1 AND ($2::bigint IS NULL OR (created_at,id) < (SELECT created_at,id FROM max_backups WHERE account=$1 AND id=$2))
           ORDER BY created_at DESC,id DESC LIMIT $3`,
        [account, before, PAGE + 1],
      );
      return {
        rows: rows.slice(0, PAGE),
        next: rows.length > PAGE ? rows[PAGE - 1].id : null,
      };
    },
    async history(account, before) {
      const { rows } = await db.query(
        `SELECT event_key AS key,day,detail FROM max_study_history WHERE account=$1
           AND ($2::text IS NULL OR (day,event_key)<($2,$3)) ORDER BY day DESC,event_key DESC LIMIT $4`,
        [account, before?.day ?? null, before?.key ?? null, PAGE + 1],
      );
      const last = rows[PAGE - 1];
      return {
        rows: rows.slice(0, PAGE),
        next: rows.length > PAGE ? { day: last.day, key: last.key } : null,
      };
    },
    async read(account, id) {
      const { rows } = await db.query(
        "SELECT workspace FROM max_backups WHERE account=$1 AND id=$2",
        [account, id],
      );
      return rows[0]?.workspace;
    },
    async erase(account) {
      await change(account, async (tx) => {
        await tx.query(
          "UPDATE max_archive_epochs SET epoch=epoch+1 WHERE account=$1",
          [account],
        );
        await tx.query("DELETE FROM max_backups WHERE account=$1", [account]);
        await tx.query("DELETE FROM max_study_history WHERE account=$1", [
          account,
        ]);
      });
    },
  };
}
