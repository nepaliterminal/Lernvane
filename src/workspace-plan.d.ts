export function workspacePlanLabel(status: {
  demo?: boolean;
  paidPlan?: "free" | "pro" | "max" | null;
  codeAccess?: boolean;
  maxCodeAccess?: boolean;
  preview?: boolean;
  billingLoading?: boolean;
  billingError?: boolean;
}): string;

export function proAccessCodeStatus(status: {
  codeExpiresAt: number | null;
  managed: boolean;
  billingLoading: boolean;
  billingError?: string;
}): string | null;
