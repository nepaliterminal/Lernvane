import type { useStudyNarration } from "./useStudyNarration";

export default function StudyVoiceControls({
  narration,
  onChange,
  disabled,
}: {
  narration: ReturnType<typeof useStudyNarration>;
  onChange: (voice: "kokoro" | "system") => void;
  disabled?: boolean;
}) {
  if (!narration.message) return null;
  return (
    <div className="hands-free-voice">
      {narration.canChoose && (
        <label>
          Voice
          <select
            value={narration.voice}
            disabled={disabled}
            onChange={(event) =>
              onChange(event.target.value === "system" ? "system" : "kokoro")
            }
          >
            <option value="kokoro">Kokoro (natural)</option>
            <option value="system">System voice</option>
          </select>
        </label>
      )}
      <p className="muted" role="status">
        {narration.message}
      </p>
    </div>
  );
}
