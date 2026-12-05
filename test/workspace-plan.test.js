import test from "node:test";
import assert from "node:assert/strict";
import { workspacePlanLabel } from "../src/workspace-plan.js";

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
