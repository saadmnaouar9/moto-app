/** The selected motorcycle must always belong to the current user's list; anything stale falls back safely. */
export function resolveSelectedId(list: readonly { id: string }[], storedId: string | null): string | null {
  if (storedId && list.some((m) => m.id === storedId)) return storedId;
  return list[0]?.id ?? null;
}

/** After deleting a motorcycle: keep the selection if it survives, otherwise pick the neighbour (or null). */
export function selectionAfterDelete(list: readonly { id: string }[], deletedId: string, selectedId: string | null): string | null {
  const rest = list.filter((m) => m.id !== deletedId);
  if (selectedId && selectedId !== deletedId && rest.some((m) => m.id === selectedId)) return selectedId;
  const idx = list.findIndex((m) => m.id === deletedId);
  return rest[Math.min(Math.max(idx, 0), rest.length - 1)]?.id ?? null;
}
