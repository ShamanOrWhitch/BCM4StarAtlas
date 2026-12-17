(function (root) {
  "use strict";

  function runtime() {
    return root.BCMiniSimAPI?.getRuntime?.();
  }

  function sector() {
    if (!runtime()?.running || root.BCMDeepSpaceWarpState?.()?.overlayHidden === false) return null;
    const snapshot = root.BCMDeepSpaceWarpGetReturnSnapshot?.();
    if (snapshot?.mode !== "closed" && snapshot?.mode !== "maze") return null;
    const current = snapshot.current;
    if (Number.isInteger(current?.x) && Number.isInteger(current?.y)) {
      return { x: current.x, y: current.y };
    }
    // A fresh cockpit spawns at ONI CSS before the first Warp map establishes navigation.
    if (snapshot.mode !== "closed" || current !== null || snapshot.currentSectorId !== null ||
        snapshot.sectorProgressed !== false || snapshot.launchSectorProgressed !== false) return null;
    const home = root.BCMSectorKinds?.START ?? { x: -40, y: 30 };
    return { x: home.x, y: home.y };
  }

  function mapIsOpen() {
    const warp = root.BCMDeepSpaceWarpState?.();
    return warp?.mode === "map" && warp.overlayHidden === false &&
      !runtime()?.root?.querySelector(".bcm-warp-overlay.is-map-only");
  }

  function openWarp() {
    if (!runtime()?.running || typeof root.BCMDeepSpaceWarpToggle !== "function") return false;
    if (mapIsOpen()) return true;
    const warp = root.BCMDeepSpaceWarpState?.();
    if (!warp?.overlayHidden || (warp.mode !== "closed" && warp.mode !== "maze")) return false;
    root.BCMDeepSpaceWarpToggle();
    return mapIsOpen();
  }

  function takeHelm() {
    if (runtime()?.running) return true;
    const start = root.document?.querySelector(".bcm-mini-sim .bcm-mini-sim-start:not(.hidden)");
    if (!start || start.disabled || start.hidden) return false;
    start.click();
    return true;
  }

  function selectedShip() {
    return root.BCMiniSimAPI?.getVoyageShip?.() ?? {id:"calico-evac",name:"Calico Evac"};
  }
  function postLabel(post,english) { return root.BCMiniSimAPI?.getCrewPostLabel?.(post,english); }
  function damage(shipId = "calico-evac") {
    const D = root.BCMShipDamage;
    return D?.shipInfo?.().id === shipId ? D : null;
  }
  function bindDamage(shipId) {
    if (selectedShip()?.id !== shipId) return null;
    return root.BCMiniSimAPI?.bindVoyageDamage?.(shipId) ?? damage(shipId);
  }
  const sessions=new Map();
  function bindSession(session){if(session?.shipId)sessions.set(session.shipId,session);}
  function helmThrustAllowed(shipId=selectedShip()?.id){
    if(shipId!=="calico-evac")return true;
    const D=damage(shipId);if(!D)return false;
    let session=sessions.get(shipId);
    if(!session&&root.BCMCalicoVoyageCore&&root.BCMCalicoDeckCore){
      let storage;try{storage=root.localStorage;}catch{}
      session=root.BCMCalicoVoyageCore.createSession(storage,shipId,root.BCMCalicoDeckCore);bindSession(session);
    }
    if(session)return session.helmReady(D);
    // The initial cockpit can launch before any deck panel has mounted.
    const pilot=root.BCMCalicoVoyageCore?.rosterFor(shipId)?.find(p=>p.post==="pilot"||p.id==="pilot");
    return !!pilot&&!D.crewSurvival?.(pilot.id)?.incapacitated&&!D.isCrewSurvivalClaimed?.(pilot.id)&&(D.systemPower?.("helm")??1)>0;
  }
  function damageIdle(preflightActive = false) {
    const rt = runtime();
    return rt?.damageClockActive === false && (rt.running || preflightActive === true);
  }
  root.BCMCalicoVoyageHost = Object.freeze({ sector, openWarp, takeHelm, damage, bindDamage, damageIdle, selectedShip, postLabel, bindSession, helmThrustAllowed, running:()=>!!runtime()?.running });
})(typeof window !== "undefined" ? window : globalThis);
