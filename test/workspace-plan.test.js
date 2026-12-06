import test from "node:test";
import assert from "node:assert/strict";
import { proAccessCodeStatus, workspacePlanLabel } from "../src/workspace-plan.js";

test("distinguishes subscription, browser-local access, and preview", () => {
  assert.equal(workspacePlanLabel({ paidPlan: "pro", codeAccess: true }), "Pro subscription");
  assert.equal(workspacePlanLabel({ paidPlan: "max", preview: true }), "Max plan");
  assert.equal(workspacePlanLabel({ codeAccess: true }), "Pro · this browser");
  assert.equal(workspacePlanLabel({ preview: true }), "Pro preview");
  assert.equal(workspacePlanLabel({ demo: true, codeAccess: true }), "Demo · Free plan");
});
test("never reports Free while a subscription is awaiting verification", () => {
  assert.equal(workspacePlanLabel({ billingLoading: true }), "Checking plan…");
  assert.equal(workspacePlanLabel({ billingError: true }), "Plan not verified");
  assert.equal(workspacePlanLabel({ paidPlan: "free" }), "Free plan");
});

test("only promises no subscription for confirmed code-only Pro", () => {
  const code = { codeExpiresAt: 2_000_000_000_000 };
  assert.equal(proAccessCodeStatus(code), "Active via access code; no subscription");
  assert.equal(proAccessCodeStatus({ ...code, managed: true }), null);
  assert.equal(proAccessCodeStatus({ codeExpiresAt: null }), null);
  assert.equal(proAccessCodeStatus({ ...code, billingLoading: true }), "Active via access code");
  assert.equal(proAccessCodeStatus({ ...code, billingError: "Unavailable" }), "Active via access code");
});
