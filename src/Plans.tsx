import { isTrialLink, recordTrialVisit } from "../docs/trial-link.js";
import React, { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { AI_LIMITS } from "../docs/ai-policy.js";
import { isPro } from "../docs/study-data.js";
import { securityRequest } from "./security";
import { proAccessCodeStatus } from "./workspace-plan.js";
import { countLabel } from "./countLabel";
import { useApp, Tag, Section } from "./WorkspaceUI";

const freeFeatures = [
  "Dashboard and study overview",
  "Up to 5 subjects",
  "Notes editor",
  "Basic flashcards (up to 100)",
  "Manual quiz creation",
  "3 AI study sets per day",
  `Basic AI tutor (${AI_LIMITS.free.tutor} messages/day)`,
  "Pomodoro timer",
  "Daily study goals and streaks",
  "Calendar, planner and assignments",
  "Grade calculator and progress tracking",
  "Light and dark themes",
  "Mistake bank",
  "Graded test photo import with targeted practice",
];

const proFeatures = [
  "Unlimited subjects and flashcards",
  "10 AI study sets per day",
  `Advanced AI tutor (${AI_LIMITS.pro.tutor} messages/day)`,
  "PDF and textbook uploads",
  "Worksheet photos to flashcards and quizzes",
  "5 AI summaries, guides, and essay reviews combined per day",
  "Personalized practice questions",
  "Adaptive quiz difficulty",
  "Advanced spaced repetition",
  "Recall rounds for missed questions",
  "Exam simulator",
  "Detailed learning analytics",
  "Topic mastery and knowledge maps",
  "Grade predictions",
  "Automatic revision scheduling",
  "Custom study plans",
  "Export notes, guides and flashcards",
  "Priority in-browser AI queue",
];

export function Plans({
  access,
  setAccess,
  billingEnabled,
  maxCheckout,
  managed,
  billingLoading,
  billingError,
  refreshBilling,
  signedIn,
  startBilling,
  cancelBilling,
  cancelScheduled,
  codeExpiresAt,
  maxCodeExpiresAt,
  maxCodeToken,
  setMaxCodeExpiresAt,
  removeCodeAccess,
}: {
  access: any;
  setAccess: (v: any) => void;
  billingEnabled: boolean;
  maxCheckout: boolean;
  managed: boolean;
  signedIn: boolean;
  billingLoading: boolean;
  billingError?: string;
  refreshBilling: () => void;
  startBilling: (plan: "max" | "pro") => Promise<void>;
  cancelBilling: () => Promise<void>;
  cancelScheduled: boolean;
  codeExpiresAt: number | null;
  maxCodeExpiresAt: number | null;
  maxCodeToken: () => Promise<string>;
  setMaxCodeExpiresAt: (expiresAt: number) => void;
  removeCodeAccess: () => Promise<void>;
}) {
  const { pro, max, preview, setPreview, notify, go } = useApp();
  const codeStatus = proAccessCodeStatus({
    codeExpiresAt,
    managed,
    billingLoading,
    billingError,
  });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isTrialLink()) recordTrialVisit();
  }, []);
  async function bill(plan: "max" | "pro") {
    setBusy(true);
    try {
      await startBilling(plan);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const [canceled, setCanceled] = useState(false);
  async function cancel() {
    setBusy(true);
    try {
      await cancelBilling();
      setCanceled(true);
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function removeAccess() {
    setBusy(true);
    try {
      await removeCodeAccess();
      notify("Access-code Pro removed from this browser.");
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function unlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const isMaxCode = code.trim().startsWith("LERNVANE-MAX-");
      if (!isMaxCode && isPro(access))
        throw Error("Pro is already active. Keep your code for renewal.");
      if (!isMaxCode && !/^(?:LERNVANE|CRAMLY)-PRO-/.test(code.trim()))
        throw Error("Enter a Pro or Max unlock code from the site owner.");
      const result = await securityRequest(
        "redeem",
        { code: code.trim() },
        isMaxCode ? await maxCodeToken() : undefined,
      );
      setCode("");
      if (result.plan === "max") {
        setMaxCodeExpiresAt(result.expiresAt);
        notify(
          `Max unlocked for ${countLabel(result.days, "day")} on your Lernvane account.`,
        );
        return;
      }
      setAccess(result.access);
      try {
        localStorage.setItem("cramly:access", JSON.stringify(result.access));
      } catch {
        /* The server cookie restores this grant on reload. */
      }
      notify(
        `Pro unlocked for ${countLabel(result.days, "day")} on this browser.`,
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {isTrialLink() && (
        <section id="pricing" className="panel">
          <h2>Try Pro or Max free for 7 days</h2>
          <p>
            Choose your first subscription below. Card required. Cancel in Plans
            before the trial ends to avoid a charge.
          </p>
        </section>
      )}
      {billingError && (
        <Section title="Subscription status unavailable">
          <p role="status">{billingError}</p>
          <button type="button" onClick={refreshBilling}>
            Retry subscription check
          </button>
        </Section>
      )}
      {managed && (
        <Section title="Your subscription">
          {cancelScheduled || canceled ? (
            <p role="status">
              Auto-renewal is off. Your subscription ends at the end of this
              billing period.
            </p>
          ) : (
            <>
              <p>
                Cancel anytime and keep access through the end of this billing
                period.
              </p>
              <button
                type="button"
                className="cancel-subscription"
                onClick={cancel}
                disabled={busy || billingLoading}
              >
                Cancel subscription
              </button>
            </>
          )}
        </Section>
      )}
      {codeExpiresAt !== null && (
        <Section title="Pro access code">
          <p>
            This code unlocks Pro in this browser only. It is separate from a
            Stripe subscription.
          </p>
          <button
            type="button"
            className="cancel-subscription"
            disabled={busy}
            onClick={removeAccess}
          >
            Remove Pro access
          </button>
        </Section>
      )}
      <div className="pricing-intro">
        <span className="tiny-caps">Free · Pro · Max</span>
        <h2>
          Your study tools,
          <br />
          <em>at your own pace.</em>
        </h2>
        <p>
          Start with the essentials, add guided practice, or study without daily
          AI caps.
        </p>
      </div>
      <div className="pricing-grid max-plans">
        <section className="pricing-card">
          <Tag>Free forever</Tag>
          <h2>Free</h2>
          <div className="price">
            $0<span>/ forever</span>
          </div>
          <p>Everything needed to study and stay organized.</p>
          {preview && (
            <button
              type="button"
              className="wide"
              onClick={() => {
                setPreview(false);
                go("Overview");
              }}
            >
              End Pro preview
            </button>
          )}
          <ul>
            {freeFeatures.map((f) => (
              <li key={f}>
                <Check size={15} />
                {f}
              </li>
            ))}
          </ul>
        </section>
        <section className="pricing-card pro-price">
          <Tag color="peach">A more personal way to learn</Tag>
          <h2>Lernvane Pro</h2>
          {codeStatus && (
            <p className="small">Stripe Pro subscription pricing</p>
          )}
          <div className="price">
            $5.99<span>/ month</span>
          </div>
          <p>
            Upgrade for a higher daily AI allowance, even if you’ve used all
            your Free credits today.
          </p>
          <button
            className="primary wide"
            disabled={
              !billingEnabled ||
              busy ||
              billingLoading ||
              !!billingError ||
              (!managed && pro)
            }
            onClick={() => bill("pro")}
          >
            {managed
              ? "Manage subscription"
              : max
                ? "Included with Max"
                : pro
                  ? preview && !codeStatus
                    ? "Trying Pro tools"
                    : "Pro active"
                  : !billingEnabled
                    ? "Subscriptions coming soon"
                    : billingLoading
                      ? "Checking subscription…"
                      : billingError
                        ? "Subscription status unavailable"
                        : signedIn
                          ? "Subscribe with Stripe"
                          : "Sign in to subscribe"}
          </button>
          {codeStatus ? (
            <>
              <p className="muted small">{codeStatus}</p>
              {billingEnabled && isTrialLink() && (
                <p className="muted small">
                  New Stripe Pro subscriptions start with 7 days free, then
                  $5.99/month. Card required.
                </p>
              )}
            </>
          ) : (
            <p className="muted small">
              {billingError ||
                (billingEnabled
                  ? isTrialLink()
                    ? "First subscription: 7 days free, then $5.99/month. Card required. Cancel in Plans before the trial ends to avoid a charge."
                    : "$5.99 billed monthly starting at checkout. Cancel in Plans."
                  : "You can still activate Pro with a code from the site owner.")}
            </p>
          )}
          <strong>Everything in Free, plus:</strong>
          <ul>
            {proFeatures.map((f) => (
              <li key={f}>
                <Check size={15} />
                {f}
              </li>
            ))}
          </ul>
        </section>
        <section className="pricing-card max-price">
          <span className="tiny-caps">Black &amp; gold edition</span>
          <h2>Lernvane Max</h2>
          <div className="price">
            $11.99<span>/ month</span>
          </div>
          <p>
            Keep asking, keep practicing. Your tutor and quizzes have no daily
            Lernvane cap.
          </p>
          <button
            className="primary wide"
            onClick={() => bill("max")}
            disabled={
              busy ||
              billingLoading ||
              !!billingError ||
              !billingEnabled ||
              (!maxCheckout && !max) ||
              (!managed && maxCodeExpiresAt !== null)
            }
          >
            {!managed && maxCodeExpiresAt !== null
              ? "Max active via access code"
              : !billingEnabled || (!maxCheckout && !max)
                ? "Max checkout unavailable"
                : billingLoading
                  ? "Checking subscription…"
                  : billingError
                    ? "Subscription status unavailable"
                    : managed
                      ? max
                        ? "Manage Max subscription"
                        : "Change plan in Stripe"
                      : signedIn
                        ? "Subscribe to Max"
                        : "Sign in for Max"}
          </button>
          <p className="small">
            {!managed && maxCodeExpiresAt !== null
              ? `Access code expires ${new Date(maxCodeExpiresAt).toLocaleDateString()} — no recurring billing.`
              : isTrialLink()
                ? "First subscription: 7 days free, then $11.99/month. Card required. Cancel in Plans before the trial ends to avoid a charge."
                : "$11.99 billed monthly starting at checkout. Cancel in Plans."}
          </p>
          <strong>Everything in Pro, plus:</strong>
          <ul>
            {[
              "No daily cap on text AI (shared capacity applies)",
              "Up to 4 hosted audio & video analyses per day",
              "Double crams on study rewards",
              "Black and gold Max desk and badge",
              "Early access to new Max tools",
              "Priority support from the Lernvane owner",
            ].map((f) => (
              <li key={f}>
                <Check size={15} />
                {f}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="grid-two">
        <Section title="Already have an access code?">
          <form onSubmit={unlock}>
            <label className="field">
              Your Lernvane code
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="LERNVANE-…"
                autoComplete="off"
                autoCapitalize="characters"
                required
              />
            </label>
            <button className="primary" disabled={busy}>
              {busy ? "Checking…" : "Redeem access code"}
            </button>
          </form>
          {maxCodeExpiresAt !== null && (
            <p className="muted">
              Max access code active on this account until{" "}
              {new Date(maxCodeExpiresAt).toLocaleString()}.
            </p>
          )}
          {codeExpiresAt !== null && (
            <p className="muted">
              Active until {new Date(codeExpiresAt).toLocaleDateString()} on
              this browser.
            </p>
          )}
        </Section>
        <Section title="A note about this version">
          <p className="muted">
            Your workspace is stored in this browser. Stripe subscriptions
            follow your Lernvane account across devices. A Pro access code only
            unlocks the browser where you redeem it. Shared AI capacity and
            burst limits apply to every plan.
          </p>
          <p className="muted small">
            You can redeem the same code in another browser before its
            activation deadline. Max codes can only be redeemed once and follow
            the account that redeems them. The Pro preview is local to this
            browser.
          </p>
          {import.meta.env.VITE_ENABLE_PRO_PREVIEW === "true" && (
            <button
              onClick={() => {
                setPreview(!preview);
                notify(
                  preview
                    ? "Back to Free. Extra content is retained."
                    : "Pro preview enabled. No purchase or payment required.",
                );
              }}
            >
              {preview ? "End Pro preview" : "Try Pro tools in this preview"}
              <ArrowRight size={16} />
            </button>
          )}
          <p className="muted small">
            Cloud tools depend on provider availability and their own limits.
            Priority applies to this browser’s queue, not the provider’s
            infrastructure.
          </p>
        </Section>
      </div>
    </>
  );
}
