import { Download, Upload, Lock } from "lucide-react";
import { State, today } from "./model";
import { importClassicDecks } from "./classicImport";
import { withSessionIds } from "./session-history.js";
import { invalidBackupSection } from "./backup";
import { lockWebsite } from "./security";
import { withoutTimer } from "./focus-timer.js";
import { useApp, Section, confirmEdit } from "./WorkspaceUI";
import { validState, legacy, saveFile } from "./workspaceFiles";

export function Preferences({
  uid,
  clearWorkspace,
  restoreBackup,
}: {
  uid: string;
  clearWorkspace: () => void;
  restoreBackup: (next: State) => void;
}) {
  const { s, set, settings, setSettings, notify, pro, demo } = useApp();
  async function importLegacy() {
    const decks = legacy().decks;
    if (!Array.isArray(decks) || !decks.length) {
      notify("No saved classic decks found on this browser.");
      return;
    }
    const date = today();
    const message = await new Promise<string>((resolve) => {
      set((current) => {
        const result = importClassicDecks(current, decks, pro, date);
        resolve(result.message);
        return result.state;
      });
    });
    notify(message);
  }
  async function importBackup(file?: File) {
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024)
        throw Error("Choose a backup under 20 MB.");
      const parsed = JSON.parse(await file.text());
      if (!validState(parsed))
        throw Error("This is not a Lernvane workspace backup.");
      const invalid = invalidBackupSection(parsed);
      if (invalid)
        throw Error(
          `Cannot restore this backup: invalid ${invalid}. Your workspace is unchanged.`,
        );
      if (!pro && (parsed.subjects.length > 5 || parsed.cards.length > 100))
        throw Error(
          "This backup exceeds Free limits. Unlock Pro to restore it.",
        );
      restoreBackup(withoutTimer(parsed));
    } catch (e) {
      notify((e as Error).message);
    }
  }
  return (
    <div className="settings-layout">
      <Section title="Make yourself at home">
        <button onClick={() => lockWebsite().catch((e) => notify(e.message))}>
          <Lock size={15} />
          Lock website
        </button>
        <label className="field">
          What should we call you?
          <input
            value={s.name}
            maxLength={40}
            onChange={(e) => set((old) => ({ ...old, name: e.target.value }))}
          />
        </label>
        <label className="field">
          Your daily study intention (minutes)
          <input
            type="number"
            min="1"
            max="1440"
            value={s.goal}
            onChange={(e) =>
              set((old) => ({
                ...old,
                goal: Math.max(1, Math.min(1440, Number(e.target.value))),
              }))
            }
          />
        </label>
        <div className="field">
          Appearance
          <div className="segmented">
            <button
              className={s.theme === "light" ? "selected" : ""}
              onClick={() => set((old) => ({ ...old, theme: "light" }))}
            >
              Light
            </button>
            <button
              className={s.theme === "dark" ? "selected" : ""}
              onClick={() => set((old) => ({ ...old, theme: "dark" }))}
            >
              Sunset
            </button>
          </div>
        </div>
        <p className="muted small">
          Study materials are stored in this browser. Export a backup before
          changing devices or clearing browser data.
        </p>
      </Section>
      <Section title="AI, on your terms">
        <label className="check-field">
          <input
            type="checkbox"
            checked={settings.provider === "offline"}
            disabled={demo}
            onChange={(event) =>
              setSettings({
                provider: event.target.checked ? "offline" : "cloud",
              })
            }
          />
          Generate study sets locally
        </label>
        <p className="muted">
          Lernvane AI sends submitted material to an external AI service. Local
          generation uses rules and keeps your notes on this device. Tutoring
          and other AI tools require Lernvane AI.
          {demo &&
            " The demo always generates locally; create a free account to use Lernvane AI."}
        </p>
      </Section>
      <Section title="Your work stays yours">
        <p className="muted">
          Workspaces are saved on this device, separately for each Google
          account. Export a file backup before clearing browser data. Max
          members can also save and restore private cloud backups in the Max
          workspace.
        </p>
        <div className="row wrap">
          <button
            onClick={() =>
              saveFile(
                "lernvane-backup-" + today() + ".json",
                JSON.stringify(withoutTimer(withSessionIds(s, uid)), null, 2),
                "application/json",
              )
            }
          >
            <Download size={15} />
            Backup workspace
          </button>
          <label className="button">
            <Upload size={15} />
            Restore backup
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => {
                importBackup(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button onClick={importLegacy}>Import classic decks</button>
        </div>
        <p className="muted small">
          A full data backup is free. Formatted note, guide and card exports are
          Pro tools. Backups do not include saved paid results, API keys, or Pro
          access codes.
        </p>
        <a href="/index.html">Open classic Lernvane</a>
      </Section>
      <Section title="Add Lernvane to your iPhone">
        <ol className="install-steps">
          <li>Open Lernvane in Safari.</li>
          <li>Tap Share, then “Add to Home Screen”.</li>
          <li>Tap Add. Your study space is one tap away.</li>
        </ol>
        <p className="muted small">
          An internet connection is needed to load Lernvane and use cloud tools.
          Offline installation is not supported.
        </p>
      </Section>
      <Section title="A fresh start">
        <p className="muted">
          Remove this workspace’s content and start empty. Your account, API
          settings and access code are unchanged.
        </p>
        <button
          className="danger"
          onClick={() => {
            if (
              confirmEdit(
                notify,
                "Delete all local content for this workspace, including saved paid results? Your crams balance will not change.",
              )
            ) {
              clearWorkspace();
            }
          }}
        >
          Clear this workspace
        </button>
      </Section>
    </div>
  );
}
