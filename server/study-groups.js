import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { database } from "./database.js";
import { requireMax } from "./max.js";
import { privateHeaders } from "./security.js";

export const groupBodyLimit = 256 * 1024;
class GroupError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function fail(status, message) {
  throw new GroupError(status, message);
}
const missing = () => fail(404, "Group or deck not found.");
function label(value, max, field) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    value.includes("\0")
  )
    fail(400, `Use 1–${max} characters for ${field}.`);
  return value.trim();
}
function id(value) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  )
    missing();
  return value;
}
function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function snapshot(body) {
  const title = label(body.title, 80, "the deck title");
  if (
    !Array.isArray(body.cards) ||
    !body.cards.length ||
    body.cards.length > 50
  )
    fail(400, "Share between 1 and 50 cards at a time.");
  const cards = body.cards.map((c) => ({
    front: label(c?.front, 1000, "each card front"),
    back: label(c?.back, 2000, "each card back"),
  }));
  const backs = [...new Set(cards.map((c) => c.back))];
  const questions =
    backs.length < 2
      ? []
      : shuffled(
          cards
            .filter(
              (c) =>
                !cards.some(
                  (other) => other.front === c.front && other.back !== c.back,
                ),
            )
            .filter(
              (c, i, all) =>
                all.findIndex((other) => other.front === c.front) === i,
            ),
        )
          .slice(0, 10)
          .map(({ front, back }) => {
            const options = shuffled([
              back,
              ...shuffled(backs.filter((v) => v !== back)).slice(0, 3),
            ]);
            return { prompt: front, options, answer: options.indexOf(back) };
          });
  return { title, cards, questions };
}

async function run(tx, account, body) {
  const rows = async (sql, args) => (await tx.query(sql, args)).rows;
  const { action } = body;
  if (action === "list")
    return {
      groups: await rows(
        "SELECT g.id,g.name FROM study_groups g JOIN study_group_members m ON m.group_id=g.id WHERE m.account=$1 ORDER BY g.created_at,g.id",
        [account],
      ),
    };
  if (action === "create" || action === "join") {
    const nickname = label(body.nickname, 32, "your group nickname");
    // Concurrent creates/joins by one member must see each other's quota updates.
    await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      account,
    ]);
    let groupId;
    if (action === "join") {
      const code = label(body.code, 32, "the invite code").toUpperCase();
      const [group] = await rows(
        "SELECT id FROM study_groups WHERE invite=$1 FOR UPDATE",
        [code],
      );
      if (!group) fail(404, "That invite code does not match a group.");
      groupId = group.id;
      const members = await rows(
        "SELECT account,nickname FROM study_group_members WHERE group_id=$1",
        [groupId],
      );
      if (members.some((m) => m.account === account)) return { groupId };
      if (
        members.some((m) => m.nickname.toLowerCase() === nickname.toLowerCase())
      )
        fail(
          409,
          "Choose a different nickname; that one is already in this group.",
        );
      if (members.length >= 40) fail(409, "This group is full (40 members).");
    }
    if (
      (
        await rows(
          "SELECT group_id FROM study_group_members WHERE account=$1",
          [account],
        )
      ).length >= 20
    )
      fail(409, "Leave a group before adding another (20 maximum).");
    if (action === "create") {
      groupId = randomUUID();
      await tx.query(
        "INSERT INTO study_groups (id,name,owner_account,invite) VALUES ($1,$2,$3,$4)",
        [
          groupId,
          label(body.name, 60, "the group name"),
          account,
          randomBytes(8).toString("hex").toUpperCase(),
        ],
      );
    }
    await tx.query(
      "INSERT INTO study_group_members (group_id,account,nickname) VALUES ($1,$2,$3)",
      [groupId, account, nickname],
    );
    return { groupId };
  }
  const groupId = id(body.groupId);
  const [group] = await rows(
    "SELECT g.name,g.owner_account=$2 AS owner,CASE WHEN g.owner_account=$2 THEN invite END AS invite FROM study_groups g JOIN study_group_members m ON m.group_id=g.id WHERE g.id=$1 AND m.account=$2 FOR UPDATE OF g",
    [groupId, account],
  );
  if (!group) missing();
  if (action === "group") {
    const members = await rows(
      "SELECT nickname,account=$2 AS me FROM study_group_members WHERE group_id=$1 ORDER BY nickname,account",
      [groupId, account],
    );
    const decks = await rows(
      "SELECT d.id,d.title,m.nickname AS author,jsonb_array_length(d.cards) AS count,jsonb_array_length(d.questions) AS total FROM study_group_decks d JOIN study_group_members m ON (d.group_id,d.author)=(m.group_id,m.account) WHERE d.group_id=$1 ORDER BY d.created_at DESC,d.id",
      [groupId],
    );
    return { ...group, members, decks };
  }
  if (action === "leave") {
    if (group.owner) fail(409, "Delete the group instead of leaving it.");
    await tx.query(
      "DELETE FROM study_group_members WHERE group_id=$1 AND account=$2",
      [groupId, account],
    );
    return {};
  }
  if (action === "delete") {
    if (!group.owner) fail(403, "Only the owner can delete the group.");
    await tx.query("DELETE FROM study_groups WHERE id=$1", [groupId]);
    return {};
  }
  if (action === "share") {
    const { title, cards, questions } = snapshot(body);
    if (
      (
        await rows("SELECT id FROM study_group_decks WHERE group_id=$1", [
          groupId,
        ])
      ).length >= 30
    )
      fail(409, "Remove a shared deck before adding another (30 maximum).");
    const deckId = randomUUID();
    await tx.query(
      "INSERT INTO study_group_decks (group_id,id,author,title,cards,questions) VALUES ($1,$2,$3,$4,$5,$6)",
      [
        groupId,
        deckId,
        account,
        title,
        JSON.stringify(cards),
        JSON.stringify(questions),
      ],
    );
    return { deckId };
  }
  const deckId = id(body.deckId);
  const [deck] = await rows(
    "SELECT title,cards,questions,author=$3 AS mine FROM study_group_decks WHERE group_id=$1 AND id=$2",
    [groupId, deckId, account],
  );
  if (!deck) missing();
  if (action === "unshare") {
    if (!deck.mine && !group.owner)
      fail(403, "Only the author or group owner can remove this deck.");
    await tx.query(
      "DELETE FROM study_group_decks WHERE group_id=$1 AND id=$2",
      [groupId, deckId],
    );
    return {};
  }
  if (action === "submit") {
    const { answers } = body;
    if (
      !deck.questions.length ||
      !Array.isArray(answers) ||
      answers.length !== deck.questions.length ||
      !answers.every(
        (v, i) =>
          Number.isInteger(v) && v >= 0 && v < deck.questions[i].options.length,
      )
    )
      fail(400, "Choose one answer for every question.");
    const correct = deck.questions.filter(
      (q, i) => q.answer === answers[i],
    ).length;
    await tx.query(
      "INSERT INTO study_group_scores (group_id,deck_id,account,correct) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING",
      [groupId, deckId, account, correct],
    );
  } else if (action !== "deck") fail(400, "Unknown group action.");
  const scores = await rows(
    "SELECT m.nickname,s.correct,s.account=$3 AS me FROM study_group_scores s JOIN study_group_members m ON (m.group_id,m.account)=(s.group_id,s.account) WHERE s.group_id=$1 AND s.deck_id=$2 ORDER BY s.correct DESC,m.nickname,s.account",
    [groupId, deckId, account],
  );
  return {
    ...deck,
    questions: deck.questions.map(({ prompt, options }) => ({
      prompt,
      options,
    })),
    scores,
  };
}

export async function handleStudyGroups(request, env = process.env, deps = {}) {
  const json = (value, status = 200) =>
    Response.json(value, { status, headers: privateHeaders() });
  try {
    const auth = await (deps.requireMax ?? requireMax)(request, env);
    if (auth.response) return auth.response;
    if (!auth.account)
      return json({ error: "Sign in to use study groups." }, 401);
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return json({ error: "Send a JSON request." }, 415);
    const chunks = [];
    let size = 0;
    for await (const chunk of request.body ?? []) {
      size += chunk.byteLength;
      if (size > groupBodyLimit)
        fail(413, "This deck is too large to share at once.");
      chunks.push(chunk);
    }
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {}
    if (!body || typeof body !== "object" || Array.isArray(body))
      fail(400, "Invalid group request.");
    const tx = await (deps.db ?? database(env)).connect();
    try {
      await tx.query("BEGIN");
      const result = await run(tx, auth.account, body);
      await tx.query("COMMIT");
      return json(result);
    } catch (error) {
      await tx.query("ROLLBACK");
      throw error;
    } finally {
      tx.release();
    }
  } catch (error) {
    return error instanceof GroupError
      ? json({ error: error.message }, error.status)
      : json(
          { error: "Study groups are unavailable. Try again shortly." },
          503,
        );
  }
}
