import { SHOP } from "./cramCatalog.js";

export function extraAI(kind, balance, confirm, debit) {
  if (kind !== "tutor" && kind !== "quiz") return null;
  const label = kind === "tutor" ? "message" : "AI quiz";
  const cost = SHOP[kind].cost;
  if (balance < cost)
    throw Error(
      `Daily limit reached. You need ${cost} crams for an extra ${label}.`,
    );
  if (
    !confirm(
      `Daily limit reached. Spend ${cost} crams on one extra ${label}? You only pay for a successful result.`,
    )
  )
    throw Error("Canceled. No crams spent.");
  const id = crypto.randomUUID();
  return async (success, hasQuiz = true, output) => {
    if (success && hasQuiz)
      await debit({ action: "spend", item: kind, id }, output);
  };
}
