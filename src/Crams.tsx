import { useState } from "react";
import { Coins, Flame, Palette } from "lucide-react";
import { PACKS, REWARDS, SHOP } from "./cramCatalog.js";
import type { useCrams } from "./useCrams";
const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    cents / 100,
  );

export default function Crams({
  crams,
  max,
  enabled,
  signedIn,
  signIn,
  theme,
  applyTheme,
}: {
  crams: ReturnType<typeof useCrams>;
  max: boolean;
  enabled: boolean;
  signedIn: boolean;
  signIn: () => void;
  theme: string;
  applyTheme: (theme: string) => void;
}) {
  const { wallet, error, act, refresh } = crams;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function buy(item: string, topUp = false) {
    if (busy || !wallet) return;
    setBusy(true);
    setMessage("");
    try {
      const id = crypto.randomUUID();
      if (topUp) {
        const { url } = await act({ action: "checkout", pack: item, id });
        location.assign(url);
      } else {
        await act({ action: "spend", item, id });
        if (item !== "freeze") applyTheme(item);
        setMessage(
          item === "freeze"
            ? "Your freeze is ready for one missed day."
            : "Theme unlocked and applied.",
        );
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="crams-page">
      <section className="panel cram-balance">
        <div>
          <p className="eyebrow">
            <Coins size={16} /> Your wallet
          </p>
          <h2>
            {wallet
              ? wallet.balance.toLocaleString() + " crams"
              : "Study earns crams."}
          </h2>
          <p>
            {wallet
              ? `${wallet.streak}-day study streak · ${wallet.freeze ? "Freeze ready" : "No freeze equipped"}`
              : "Crams stay with your Google account, even when you switch devices."}
          </p>
        </div>
        {!enabled ? (
          <span>Wallet not available yet.</span>
        ) : !signedIn ? (
          <button className="primary" onClick={signIn}>
            Sign in with Google
          </button>
        ) : (
          <button onClick={refresh}>Refresh balance</button>
        )}
      </section>
      <div role="status">
        {error ||
          message ||
          (signedIn && enabled && !wallet ? "Loading your wallet…" : "")}
      </div>
      <section className="panel">
        <h2>Earn by studying</h2>
        <ul>
          <li>
            After a quiz, solve the bonus question:{" "}
            {REWARDS.quiz * (max ? 2 : 1)} crams per distinct quiz, up to{" "}
            {REWARDS.quizzesPerDay} quizzes a day.
          </li>
          <li>
            Finish a focus timer: {max ? "2 crams" : "1 cram"} per minute, up to{" "}
            {REWARDS.focusPerDay} minutes a day.
          </li>
          <li>
            Keep a study streak: {REWARDS.streak * (max ? 2 : 1)} bonus crams
            each day after the first. Days reset at midnight UTC.
          </li>
        </ul>
      </section>
      <section className="panel">
        <h2>Spend your crams</h2>
        {(["forest", "lilac", "freeze"] as const).map((item) => {
          const owned =
            item === "freeze" ? wallet?.freeze : wallet?.themes.includes(item);
          const selected = item === "freeze" ? owned : theme === item && owned;
          return (
            <div key={item} className="cram-item">
              <div>
                {item === "freeze" ? (
                  <Flame size={18} />
                ) : (
                  <Palette size={18} />
                )}
                <strong>{SHOP[item].name}</strong>
                <small>
                  {item === "freeze"
                    ? "Bridges one missed study day automatically."
                    : "A permanent workspace color palette."}
                </small>
              </div>
              <button
                disabled={
                  busy ||
                  !wallet ||
                  selected ||
                  (!owned && wallet.balance < SHOP[item].cost)
                }
                onClick={() => (owned ? applyTheme(item) : buy(item))}
              >
                {selected
                  ? item === "freeze"
                    ? "Equipped"
                    : "Applied"
                  : owned
                    ? "Apply theme"
                    : SHOP[item].cost + " crams"}
              </button>
            </div>
          );
        })}
        <p>
          {max ? (
            "Unlimited tutor messages and AI quizzes are included with Max."
          ) : (
            <>
              Used your daily AI allowance? An extra tutor message costs{" "}
              {SHOP.tutor.cost} crams; an extra AI quiz costs {SHOP.quiz.cost}.
              You’ll be asked before spending.
            </>
          )}
        </p>
      </section>
      <section className="panel">
        <h2>Top up</h2>
        <p>One-time purchases through Stripe. Your plan won’t change.</p>
        {Object.entries<{ units: number; cents: number }>(PACKS).map(
          ([id, pack]) => (
            <div key={id} className="cram-item">
              <strong>{pack.units.toLocaleString()} crams</strong>
              <button
                disabled={busy || !wallet?.topUps}
                onClick={() => buy(id, true)}
              >
                Buy for {money(pack.cents)}
              </button>
            </div>
          ),
        )}
        {wallet && !wallet.topUps && (
          <p>Top-ups are not available yet. You can still earn crams.</p>
        )}
      </section>
    </div>
  );
}
