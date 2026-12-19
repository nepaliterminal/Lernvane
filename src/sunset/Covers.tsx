import React from "react";
import { Layers } from "lucide-react";

// Small, single-ink diagrams printed on the folder fronts.
function Strand() {
  const path = (phase: number) =>
    Array.from({ length: 141 }, (_, i) => {
      const t = i / 140;
      const x = 66 + 32 * Math.cos(t * 3.6 * Math.PI + phase);
      return (i ? "L" : "M") + x.toFixed(1) + " " + (i - 3);
    }).join(" ");
  return (
    <g transform="rotate(29 65 65)">
      {Array.from({ length: 34 }, (_, i) => {
        const y = i * 4 + 1;
        const dx = 32 * Math.cos(((y + 3) / 140) * 3.6 * Math.PI);
        return (
          <path key={i} d={`M${66 - dx} ${y}h${2 * dx}`} strokeWidth="1.35" />
        );
      })}
      {[0, Math.PI].map((phase) => (
        <path key={phase} d={path(phase)} strokeWidth="4" />
      ))}
    </g>
  );
}
function Curve() {
  return (
    <g transform="rotate(-10 65 66)">
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          strokeWidth=".6"
          opacity=".46"
          d={`M${9 + i * 10} 10v110M9 ${10 + i * 10}h110`}
        />
      ))}
      <path
        d="M9 80h123m-7 -5 7 5-7 5M59 130V1l-5 7m5-7 5 7"
        strokeWidth="1.8"
      />
      <path d="M14 6Q64 205 114 6" strokeWidth="3.4" />
      <path d="M64 106V80" strokeDasharray="2,3" />
      <g fill="currentColor">
        <circle cx="39" cy="80" r="3.6" />
        <circle cx="89" cy="80" r="3.6" />
        <circle cx="64" cy="106" r="3" />
      </g>
    </g>
  );
}
function Column() {
  return (
    <g transform="translate(6 0) rotate(11 61 69)" strokeWidth="2.2">
      <path d="M11 15h101v6H11zM16 22l4 7h83l5-7M33 48l-3 93h63l-3-93M27 53h69v5H27zM39 30h44M39 37h44M36 46h50" />
      {[1, -1].map((dir) => (
        <g
          key={dir}
          transform={dir === 1 ? "" : "translate(123 0) scale(-1 1)"}
        >
          <path d="M42 29H25C4 29 9 57 25 53C39 51 35 34 24 36C16 37 17 48 24 47C29 47 29 41 25 41" />
        </g>
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <path
          key={i}
          d={`M${35 + i * 8} 140V66q3-10 6 0v74`}
          strokeWidth="1.3"
        />
      ))}
    </g>
  );
}
function Notebook() {
  return (
    <g transform="rotate(13 66 66)" strokeWidth="3">
      <rect x="17" y="12" width="104" height="128" rx="5" />
      <path d="M36 12v128M50 34h55m-55 15h55m-55 15h38" />
      {Array.from({ length: 7 }, (_, i) => (
        <path key={i} d={`M8 ${25 + 15 * i}h17`} />
      ))}
    </g>
  );
}
export function Cover({
  index,
  name,
  count,
  active,
  select,
}: {
  index: number;
  name: string;
  count: number;
  active: boolean;
  select: () => void;
}) {
  const Diagram = /biolog|genetic|science/i.test(name)
    ? Strand
    : /math|algebra|calculus|geometry|trig|physics|statistic/i.test(name)
      ? Curve
      : /hist|civics|government|social studies|classics/i.test(name)
        ? Column
        : Notebook;
  return (
    <button
      className="folder"
      aria-label={name}
      title={name}
      aria-pressed={active}
      onClick={select}
    >
      <span className="folder-tab" aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="sheet" aria-hidden="true" />
      <span className="face">
        <strong>{name}</strong>
        <span className="folder-count">
          <Layers size={14} />
          {count} {count === 1 ? "card" : "cards"}
        </span>
        <svg
          aria-hidden="true"
          className="drawing"
          viewBox="0 0 132 132"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Diagram />
        </svg>
      </span>
    </button>
  );
}
