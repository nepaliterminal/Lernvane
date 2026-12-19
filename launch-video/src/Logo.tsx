import type React from "react";

export const Logo: React.FC<{ readonly size: number }> = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 192 192">
    <rect width="192" height="192" rx="42" fill="#9b311e" />
    <rect x="30" y="40" width="132" height="113" rx="12" fill="#fffdf6" />
    <path
      d="M96 48v95M48 72h30m36 0h30M48 94h30m36 0h30M48 116h30m36 0h30"
      stroke="#9b311e"
      strokeWidth="5"
    />
  </svg>
);
