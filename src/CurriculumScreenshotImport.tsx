import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import type { CurriculumProfile } from "./curriculum";
import {
  applyCurriculumScreenshot,
  previewCurriculumScreenshot,
} from "./curriculum-import";
import { readCurriculumScreenshot } from "./curriculum-screenshot";
import { uid } from "./model";
import { countLabel } from "./countLabel";

export default function CurriculumScreenshotImport({
  draft,
  apply,
  disabled,
  onBusy,
}: {
  draft: CurriculumProfile;
  apply: (next: CurriculumProfile) => void;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [preview, setPreview] = useState<{ name: string; text: string } | null>(
    null,
  );
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const controller = useRef<AbortController>();
  useEffect(() => () => controller.current?.abort(), []);
  const pending = scanning || preview !== null;
  useEffect(() => onBusy(pending), [onBusy, pending]);
  const parsed = preview
    ? previewCurriculumScreenshot(draft, preview.text)
    : null;

  return (
    <section
      className="curriculum-screenshot"
      aria-label="Import curriculum screenshot"
    >
      <div className="curriculum-import">
        <label className="button">
          <ImagePlus size={15} /> Import screenshot
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={disabled || scanning}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const active = new AbortController();
              controller.current = active;
              setScanning(true);
              setError("");
              setStatus("Preparing screenshot reader…");
              try {
                const text = await readCurriculumScreenshot(
                  file,
                  active.signal,
                  setStatus,
                );
                if (!active.signal.aborted) {
                  setPreview({ name: file.name, text });
                  setStatus(
                    "Screenshot read. Review the text before adding it.",
                  );
                }
              } catch (e) {
                if (!active.signal.aborted) {
                  setError(
                    e instanceof Error
                      ? e.message
                      : "Could not read this screenshot. Try a clearer PNG or JPEG.",
                  );
                  setStatus("");
                }
              } finally {
                if (controller.current === active) {
                  controller.current = undefined;
                  setScanning(false);
                }
              }
            }}
          />
        </label>
        {scanning && (
          <button
            type="button"
            onClick={() => {
              controller.current?.abort();
              setStatus(
                "Screenshot reading canceled. Your curriculum is unchanged.",
              );
            }}
          >
            Cancel screenshot reading
          </button>
        )}
        <span className="small muted">
          PNG, JPEG or WebP · up to 10 MB · printed English
        </span>
      </div>
      <p className="small muted">
        Your screenshot stays on this device. We can fill labeled school, grade
        and course details, plus topics with explicit week ranges. Unrecognized
        information stays in the text for you to complete.
      </p>
      {status && (
        <p className="small" role="status">
          {status}
        </p>
      )}
      {error && (
        <p className="curriculum-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <div className="curriculum-screenshot-review">
          <label>
            Review screenshot text · {preview.name}
            <textarea
              rows={7}
              maxLength={40000}
              value={preview.text}
              disabled={disabled || scanning}
              onChange={(e) => setPreview({ ...preview, text: e.target.value })}
            />
          </label>
          <p className="small muted">
            Found {countLabel(Object.keys(parsed!.fields).length, "labeled detail")} and{" "}
            {countLabel(parsed!.units.length, "weekly topic")}. Check recognition errors, then
            edit any filled fields or add more topics below. Nothing is saved
            until you save your curriculum.
          </p>
          {parsed!.warnings.map((warning) => (
            <p className="small muted" key={warning}>
              {warning}
            </p>
          ))}
          <p className="small muted">
            Adding fills empty fields and appends text and topics. It won’t
            replace your existing details or change your current week.
          </p>
          <div className="curriculum-actions">
            <button
              type="button"
              className="primary"
              disabled={disabled || scanning || !preview.text.trim()}
              onClick={() => {
                try {
                  const result = applyCurriculumScreenshot(
                    draft,
                    preview.text,
                    preview.name,
                    uid,
                  );
                  apply(result.draft);
                  setPreview(null);
                  setError("");
                  setStatus(
                    `Screenshot added: ${countLabel(result.filled, "detail")} filled and ${countLabel(result.added, "topic")} added.${result.updated ? ` Objectives updated on ${countLabel(result.updated, "existing topic")}.` : ""} Review your curriculum, add anything missing, then save. ${result.warnings.join(" ")}`,
                  );
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Add to curriculum
            </button>
            <button
              type="button"
              disabled={disabled || scanning}
              onClick={() => {
                setPreview(null);
                setError("");
                setStatus(
                  "Screenshot discarded. Your curriculum is unchanged.",
                );
              }}
            >
              Discard screenshot
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
