import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { groupBodyLimit, handleStudyGroups } from "../server/study-groups.js";

const post = (body) =>
  new Request("https://study.example/api/study-groups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
test("the Max gate runs before parsing input or touching storage", async () => {
  const deny = Response.json({ error: "Max required" }, { status: 403 });
  assert.equal(
    await handleStudyGroups(
      post({ account: "owner", plan: "max" }),
      {},
      {
        requireMax: async () => ({ response: deny }),
        get db() {
          throw Error("Unexpected database access");
        },
      },
    ),
    deny,
  );
  const unavailable = await handleStudyGroups(post({ action: "list" }), {});
  assert.equal(unavailable.status, 503);
});
test("oversized bodies and invalid JSON are rejected before storage", async () => {
  const deps = { requireMax: async () => ({ account: "owner" }) };
  assert.equal(
    (await handleStudyGroups(post("x".repeat(groupBodyLimit)), {}, deps))
      .status,
    413,
  );
  assert.equal((await handleStudyGroups(post(null), {}, deps)).status, 400);
});

test(
  "two Max accounts share a private deck, take a challenge and keep their first scores",
  { skip: !process.env.CRAMLY_TEST_DATABASE_URL },
  async () => {
    const config = { connectionString: process.env.CRAMLY_TEST_DATABASE_URL };
    const schema = "groups_test_" + randomUUID().replaceAll("-", "");
    const admin = new pg.Pool(config),
      db = new pg.Pool({ ...config, options: "-c search_path=" + schema });
    const call = async (account, action, body = {}, expected = 200) => {
      const response = await handleStudyGroups(
        post({ action, ...body }),
        {},
        {
          requireMax: async () => ({ account }),
          db,
        },
      );
      const result = await response.json();
      assert.equal(response.status, expected, JSON.stringify(result));
      return result;
    };
    try {
      await admin.query("CREATE SCHEMA " + schema);
      const migration = await readFile(
        new URL("../scripts/study-groups.sql", import.meta.url),
        "utf8",
      );
      await db.query(migration);
      await db.query(migration);
      const owner = "one",
        guest = "two",
        other = "three";
      const { groupId } = await call(owner, "create", {
        name: "Exam club",
        nickname: "Owl",
      });
      const g = { groupId },
        group = await call(owner, "group", g);
      assert.deepEqual((await call(owner, "list")).groups, [
        { id: groupId, name: "Exam club" },
      ]);
      assert.deepEqual(
        (await call(other, "list", { account: owner })).groups,
        [],
      );
      await call(other, "group", { ...g, account: owner }, 404);
      await call(
        guest,
        "join",
        { code: "not-an-invite", nickname: "Fox" },
        404,
      );
      const invite = { code: group.invite.toLowerCase(), nickname: "Fox" };
      await Promise.all([
        call(guest, "join", invite),
        call(guest, "join", invite),
      ]);
      const memberView = await call(guest, "group", g);
      assert.equal(memberView.members.length, 2);
      assert.equal(memberView.invite, null);
      await call(guest, "delete", g, 403);
      await call(owner, "leave", g, 409);
      await call(owner, "share", { ...g, title: "Invalid", cards: [] }, 400);
      const cards = [
        { front: "1 + 1", back: "2" },
        { front: "2 + 2", back: "4" },
        { front: "3 + 3", back: "6" },
      ];
      const { deckId } = await call(owner, "share", {
        ...g,
        title: "Math",
        cards: cards.map((c) => ({ ...c, notes: "private", due: 23 })),
      });
      const d = { ...g, deckId };
      const deck = await call(guest, "deck", d);
      assert.deepEqual(deck.cards, cards);
      assert.equal(deck.mine, false);
      assert.equal(deck.questions.length, 3);
      assert.ok(deck.questions.every((q) => !Object.hasOwn(q, "answer")));
      const answers = deck.questions.map((q) =>
        q.options.indexOf(cards.find((c) => c.front === q.prompt).back),
      );
      const wrong = answers.map(
        (v, i) => (v + 1) % deck.questions[i].options.length,
      );
      await call(other, "deck", d, 404);
      await call(other, "submit", { ...d, answers }, 404);
      const separate = await call(other, "create", {
        name: "Other group",
        nickname: "Aid",
      });
      await call(other, "deck", { ...separate, deckId }, 404);
      await call(guest, "unshare", d, 403);
      await call(guest, "submit", { ...d, answers: answers.slice(1) }, 400);
      await call(
        guest,
        "submit",
        { ...d, score: 3, answers: [false, 1, 2] },
        400,
      );
      await call(guest, "submit", { ...d, answers: wrong, correct: 3 });
      await call(guest, "submit", { ...d, answers });
      await call(owner, "submit", { ...d, answers });
      assert.deepEqual((await call(guest, "deck", d)).scores, [
        { nickname: "Owl", correct: 3, me: false },
        { nickname: "Fox", correct: 0, me: true },
      ]);
      const short = await call(guest, "share", {
        ...g,
        title: "Solo",
        cards: [cards[0]],
      });
      assert.deepEqual(
        (await call(owner, "deck", { ...g, ...short })).questions,
        [],
      );
      await call(guest, "leave", g);
      await call(guest, "deck", d, 404);
      assert.equal((await call(owner, "deck", d)).scores.length, 1);
      assert.equal((await call(owner, "group", g)).decks.length, 1);
      await call(owner, "unshare", d);
      await call(owner, "delete", g);
      assert.deepEqual((await call(owner, "list")).groups, []);
      await call(guest, "join", invite, 404);
    } finally {
      await db.end();
      await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
      await admin.end();
    }
  },
);
