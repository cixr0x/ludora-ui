export function emptyShelfWindow() {
  return { mounted: new Set(), buffered: new Set(), visible: new Set() };
}

// Observers report only the cards whose intersection changed. Keep already
// mounted images when they leave the preload area or the shelf changes layout.
export function updateShelfWindow(previous, area, entries) {
  const ids = new Set(previous[area]);
  const mounted = new Set(previous.mounted);
  let changed = false;
  for (const { target, isIntersecting } of entries) {
    const id = target.dataset.gameId;
    if (id === undefined || ids.has(id) === isIntersecting) continue;
    changed = true;
    if (isIntersecting) {
      ids.add(id);
      mounted.add(id);
    } else {
      ids.delete(id);
    }
  }
  return changed ? { ...previous, mounted, [area]: ids } : previous;
}

export function coverWidth(height, naturalWidth, naturalHeight) {
  const width = height * naturalWidth / naturalHeight;
  return Number.isFinite(width) && width > 0 ? width : height;
}
