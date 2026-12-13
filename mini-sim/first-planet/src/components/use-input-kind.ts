import { useEffect, useState } from "react";
import { islandInputKind, type IslandInputKind } from "@/game/island/control-hints";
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
    return device.onChange(({kind}) => setKind(islandInputKind(kind, coarse())));
  }, [live]);
  return kind;
}

