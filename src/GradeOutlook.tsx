import { useState } from "react";
import type { Grade } from "./model";
import { projectedCourseGrade, requiredFinal } from "./learning.js";

export default function GradeOutlook({
  grades,
  target,
  remaining,
  average,
}: {
  grades: Grade[];
  target: number;
  remaining: number;
  average: number;
}) {
  const [expected, setExpected] = useState<number | null>(null);
  const score = expected ?? Math.round(average);
  const projected = projectedCourseGrade(grades, remaining, score);
  if (!grades.length)
    return (
      <p className="prediction">
        Add your completed grades for this subject to try a scenario.
      </p>
    );
  if (!(remaining > 0 && remaining < 100))
    return (
      <p className="prediction">
        Enter a remaining weight greater than 0% and less than 100%.
      </p>
    );
  if (projected === null)
    return (
      <p className="prediction">
        Enter completed grades whose weights add up to{" "}
        {Number((100 - remaining).toFixed(6))}% to see this scenario. Use
        percentages of the course total, not relative weights.
      </p>
    );
  const required = requiredFinal(grades, target, remaining);
  return (
    <>
      <p className="prediction">
        {required > 100 ? (
          "This target is above the possible score range."
        ) : required <= 0 ? (
          "Your entered grades already secure this target."
        ) : (
          <>
            You need approximately <strong>{required.toFixed(1)}%</strong> on
            remaining work.
          </>
        )}
        <br />
        At your current average, the projected final grade is{" "}
        <strong>{average.toFixed(1)}%</strong>.
      </p>
      <fieldset className="grade-what-if">
        <legend>What if I score…?</legend>
        <label className="field" htmlFor="what-if-score">
          Score on remaining work: {score}%
          <input
            id="what-if-score"
            type="range"
            min="0"
            max="100"
            value={score}
            aria-valuetext={score + " percent"}
            onChange={(e) => setExpected(Number(e.target.value))}
          />
        </label>
        <p>
          Projected course grade:{" "}
          <output htmlFor="what-if-score">
            <strong>{projected.toFixed(1)}%</strong>
          </output>
        </p>
        <small>
          This scenario does not change your grades. Not an official grade.
        </small>
      </fieldset>
    </>
  );
}
