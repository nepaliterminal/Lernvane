import React from "react";

export default function BrandMark({ size = 35 }: { size?: number }) {
  return (
    <img
      className="brand-icon"
      src={import.meta.env.BASE_URL + "icon.svg"}
      width={size}
      height={size}
      alt=""
    />
  );
}
