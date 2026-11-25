// Remember the on-disk version only while a tab has unsaved edits.
export function saveWorkspace(identity, state, storage) {
  try {
    storage ??= window.localStorage;
    if (
      "unsavedBase" in identity &&
      (identity.unsavedBase === undefined ||
        storage.getItem(identity.key) !== identity.unsavedBase)
    ) {
      return "conflict";
    }
    storage.setItem(identity.key, JSON.stringify(state));
    delete identity.unsavedBase;
    return "saved";
  } catch {
    if (!("unsavedBase" in identity)) {
      try {
        identity.unsavedBase = storage.getItem(identity.key);
      } catch {
        identity.unsavedBase = undefined;
      }
    }
    return "unavailable";
  }
}

export function replaceWorkspace(workspace, identity, state, storage) {
  if (workspace.current !== identity) return "stale";
  // A failed replacement is not an unsaved edit to the open workspace.
  const replacement = { ...identity };
  const outcome = saveWorkspace(replacement, state, storage);
  if (outcome === "saved") workspace.current = replacement;
  return outcome;
}
