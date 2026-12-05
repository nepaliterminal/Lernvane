export function workspacePlanLabel(status: {
  demo?: boolean;
  paidPlan?: "free" | "pro" | "max" | null;
  codeAccess?: boolean;
  preview?: boolean;
  billingLoading?: boolean;
  billingError?: boolean;
}): string;
