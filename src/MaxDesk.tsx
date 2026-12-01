import { useState, type ComponentType } from "react";
import type { MaxToolProps } from "./maxTools";
import "./max.css";

type Feature = {
  title: string;
  default: ComponentType<MaxToolProps>;
  Background?: ComponentType<MaxToolProps>;
};
const features = Object.entries(
  import.meta.glob<Feature>("./max/*/feature.tsx", { eager: true }),
).sort(([, a], [, b]) => a.title.localeCompare(b.title));

export function MaxBackground(props: MaxToolProps) {
  return (
    <>
      {features.map(([id, { Background }]) =>
        Background ? <Background key={id} {...props} /> : null,
      )}
    </>
  );
}

export default function MaxDesk(props: MaxToolProps) {
  const [selected, select] = useState("");
  const active = features.find(([id]) => selected === id)?.[1];
  return (
    <>
      <section className="max-intro">
        <span className="tiny-caps">Lernvane Max</span>
        <h2>Your Max study desk</h2>
        <p>No daily Lernvane AI cap. Earn double crams when you study.</p>
        <button onClick={() => props.go("AI studio")}>Open AI studio</button>
      </section>
      {features.length > 0 && (
        <section className="panel">
          <label className="field">
            Max tools
            <select
              value={selected}
              onChange={(e) => {
                if (props.toolExit.canLeave()) select(e.target.value);
              }}
            >
              <option value="">Choose a tool</option>
              {features.map(([id, tool]) => (
                <option key={id} value={id}>
                  {tool.title}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}
      {active && <active.default key={selected} {...props} />}
    </>
  );
}
