// One owner per raw GLTF. Procedural fallback resources are owned separately by the scene.
export function createOrbisModelLifetime<Holder extends object, Model>(release: (model: Model) => void) {
  const owned = new Map<Holder, Model>();
  const retired = new WeakSet<Holder>();
  let active = true;
  function attach(holder: Holder, model: Model, install: () => void) {
    if (!active || retired.has(holder)) { release(model); return false; }
    try { install(); } catch { release(model); return false; }
    const previous = owned.get(holder);
    if (previous !== undefined && previous !== model) release(previous);
    owned.set(holder, model);
    return true;
  }
  function retire(holder: Holder) {
    retired.add(holder);
    const model = owned.get(holder);
    if (model !== undefined) { owned.delete(holder); release(model); }
  }
  function close() {
    if (!active) return;
    active = false;
    for (const model of owned.values()) release(model);
    owned.clear();
  }
  return { attach, retire, close, size: () => owned.size };
}
