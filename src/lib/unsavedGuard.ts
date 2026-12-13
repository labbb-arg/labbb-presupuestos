const dirtyEditors = new Set<symbol>();
export function setEditorDirty(id: symbol, dirty: boolean) {
  if (dirty) dirtyEditors.add(id); else dirtyEditors.delete(id);
}
export function hasUnsavedEditors() { return dirtyEditors.size > 0; }
