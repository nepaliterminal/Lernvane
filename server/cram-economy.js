import { SHOP, REWARDS } from "../src/cramCatalog.js";
import { randomInt, randomUUID } from "node:crypto";

export class WalletError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export const emptyWallet = () => ({
  balance: 0,
  themes: [],
  freeze: false,
  streak: 0,
  lastDay: null,
  quizzes: [],
  attempt: null,
  focusMinutes: 0,
  focus: null,
});
const dayOf = (now) => Math.floor(now / 86_400_000);
export function summary(state, now) {
  const gap = dayOf(now) - state.lastDay;
  return {
    balance: state.balance,
    themes: state.themes,
    freeze: state.freeze,
    streak: gap <= (state.freeze ? 2 : 1) ? state.streak : 0,
    version: state.version,
  };
}
const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;
function validId(id) {
  if (typeof id !== "string" || !idPattern.test(id))
    throw new WalletError("Invalid activity ID.");
  return id;
}

function studyDay(s, now, multiplier) {
  const day = dayOf(now);
  if (s.lastDay !== null && s.lastDay >= day) return;
  const gap = day - s.lastDay;
  const bridge = s.lastDay !== null && gap === 2 && s.freeze;
  if (bridge) s.freeze = false;
  s.streak = s.lastDay !== null && (gap === 1 || bridge) ? s.streak + 1 : 1;
  if (s.streak > 1) s.balance += REWARDS.streak * multiplier;
  s.lastDay = day;
  s.quizzes = [];
  s.focusMinutes = 0;
}

// The practice quiz is local; only the server-issued bonus question can mint currency.
async function quizBonus(store, account, body, now, multiplier) {
  validId(body.id);
  let bonus;
  const wallet = await store.change(account, null, (s) => {
    if (
      s.lastDay === dayOf(now) &&
      (s.quizzes.includes(body.id) || s.quizzes.length >= REWARDS.quizzesPerDay)
    ) {
      bonus = { status: "limit" };
      return false;
    }
    if (body.action === "quiz-start") {
      const sessions = randomInt(2, 9),
        minutes = randomInt(5, 41);
      const token = randomUUID();
      s.attempt = {
        token,
        quiz: body.id,
        answer: sessions * minutes,
        expires: now + 600000,
      };
      bonus = {
        status: "question",
        token,
        prompt: `If you study for ${sessions} sessions of ${minutes} minutes each, how many minutes do you study in total?`,
      };
      return true;
    }
    const attempt = s.attempt;
    if (
      !attempt ||
      attempt.quiz !== body.id ||
      attempt.token !== body.token ||
      now >= attempt.expires
    )
      throw new WalletError(
        "This bonus question has expired. Start a new one.",
        409,
      );
    s.attempt = null;
    if (body.answer !== attempt.answer) {
      bonus = { status: "incorrect" };
      return true;
    }
    studyDay(s, now, multiplier);
    s.quizzes.push(body.id);
    const earned = REWARDS.quiz * multiplier;
    s.balance += earned;
    bonus = { status: "earned", earned };
    return true;
  });
  return { ...wallet, bonus };
}

// A future Max entitlement must come from the server, never the request body.
export function mutateWallet(store, account, body, now, verifiedPlan = "free") {
  const multiplier = verifiedPlan === "max" ? 2 : 1;
  const { action, id, item, minutes } = body;
  if (action === "quiz-start" || action === "quiz-finished")
    return quizBonus(store, account, body, now, multiplier);
  if (action === "focus-start" || action === "focus-finished") {
    validId(id);
    return store.change(account, null, (s) => {
      if (action === "focus-start") {
        if (![10, 15, 25, 50].includes(minutes))
          throw new WalletError("Choose a supported focus duration.");
        if (s.focus?.id === id) return false;
        s.focus = { id, minutes, ready: now + minutes * 60000 };
      } else {
        if (s.focus?.id !== id) return false;
        if (now < s.focus.ready)
          throw new WalletError("The focus timer is not finished.", 409);
        studyDay(s, now, multiplier);
        const earned = Math.min(
          s.focus.minutes,
          REWARDS.focusPerDay - s.focusMinutes,
        );
        s.balance += earned * multiplier;
        s.focusMinutes += earned;
        s.focus = null;
      }
      return true;
    });
  }
  if (action === "spend") {
    validId(id);
    if (typeof item !== "string" || !Object.hasOwn(SHOP, item))
      throw new WalletError("Unknown shop item.");
    return store.change(account, "spend:" + item + ":" + id, (s) => {
      if (s.themes.includes(item) || (item === "freeze" && s.freeze))
        return false;
      const { cost } = SHOP[item];
      if (s.balance < cost)
        throw new WalletError("Not enough crams for this purchase.", 409);
      s.balance -= cost;
      if (item === "freeze") s.freeze = true;
      if (item === "forest" || item === "lilac") s.themes.push(item);
      return true;
    });
  }
  throw new WalletError("Unknown wallet action.");
}
