import { useEffect, useState } from "react";
import { islandInputKind, type IslandInputKind } from "@/game/island/control-hints";
import { holdDuringPress } from "@/game/press-hold";
type IslandInputDevice = { kind: IslandInputKind; onChange: (fn: (detail: { kind: IslandInputKind }) => void) => () => void };
function sharedIslandDevice() {
  return (window as Window & { BCMInputDevice?: IslandInputDevice }).BCMInputDevice;
}
export function useInputKind(live: boolean) {
  const coarse = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const [kind, setKind] = useState<IslandInputKind>(() => typeof window === "undefined" ? "pointer" : islandInputKind(sharedIslandDevice()?.kind ?? (coarse() ? "touch" : "pointer"), coarse()));
  useEffect(() => {
    if (!live) return;
    const device = sharedIslandDevice();
    if (!device) return;
    setKind(islandInputKind(device.kind, coarse()));
    const held = holdDuringPress<IslandInputKind>(window, setKind);
    const off = device.onChange(({kind}) => held.set(islandInputKind(kind, coarse())));
    return () => { off(); held.dispose(); };
  }, [live]);
  return kind;
}

