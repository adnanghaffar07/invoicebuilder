"use client";
// Tracks unsaved editor changes so navigation can warn before they're lost.
let dirty = false;
export const setDirty = (v: boolean) => {
  dirty = v;
};
export const isDirty = () => dirty;
export function confirmLeave(): boolean {
  if (!dirty) return true;
  const ok = window.confirm("You have unsaved changes on this invoice. Leave without saving?");
  if (ok) dirty = false;
  return ok;
}
