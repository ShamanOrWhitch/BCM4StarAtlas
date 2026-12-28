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
  function bindSession(session){if(session?.shipId){sessions.set(session.shipId,session);callParty();}}
  // Crew a player leads on the open deck answer to the player, not to the alarm.
  let led=[];
  function setLedCrew(ids){led=Array.isArray(ids)?ids.filter(Boolean):[];}
  // The seats the players themselves walk with in the open hold.
  let played=[];
  function setHoldPlayers(ids){played=Array.isArray(ids)?ids.filter(Boolean):[];}
  const POST_X={pilot:-5.1,navigator:-4.4,weapons:-2.7,medical:-1,rig:2.6};
  // IDEA-157, step 5: who lives in the hold of a ship without the open deck. The same people answer the alarm there,
  // so the hold (hull-dive.js) draws exactly this list. A seat left empty before the flight stays empty.
  const HOLD_X=[-2.6,1.6,3.6,-.4];
  function holdCrew(shipId,chosen=null,busy=[]){
    return (root.BCMCalicoVoyageCore?.rosterFor?.(shipId)||[]).map((m,seat)=>({...m,seat,person:chosen?.find(p=>p?.shipSeat===seat)||null}))
      .filter(m=>m.post!=="pilot"&&!busy.includes(m.id)&&(!chosen||m.person)).slice(0,4).map((m,i)=>({...m,x:HOLD_X[i]}));
  }
  function callParty(){
    const D=root.BCMShipDamage;if(!D?.setPartySource||callParty.done===D)return;
    callParty.done=D;
    D.setPartySource(()=>{
      const id=D.shipInfo?.()?.id,session=sessions.get(id);
      const selection=root.BCMMiniCrewSelection,chosen=selection?.shipId===id&&Array.isArray(selection.players)?selection.players:null;
      // IDEA-160, D4: an engineer mends and pumps faster, a fit one puts the fire out faster.
      const aboard=root.BCMCrewCore?.crewAboard?.(id)?.players||chosen;
      const work=seat=>{const L=root.BCMHoldLife,p=aboard?.find(q=>q?.shipSeat===seat);if(!L?.readCrew||!p)return null;
        const s=L.readCrew(p).skills,f=n=>L.FASTER[n||0];return {repair:f(s.Engineering),pump:f(s.Engineering),fire:f(s.Fitness)};};
      if(id!=="calico-evac"||!session?.roster){
        const crew=id&&id!=="calico-evac"?holdCrew(id,chosen,played):[],away=[...led,session?.controlled?.(0),session?.controlled?.(1)];
        return crew.length?crew.filter(m=>!away.includes(m.id)).map(m=>({id:m.id,x:m.x,work:work(m.seat)})):null;
      }
      const helm=session.helmCrewId?.();
      return session.roster().map((m,seat)=>({...m,seat})).filter(m=>m.id!==helm&&!led.includes(m.id)&&!played.includes(m.id)&&m.id!==session.controlled?.(0)&&m.id!==session.controlled?.(1))
        .map((m,i)=>({id:m.id,x:(POST_X[m.post]??0)+(i%3-1)*.3,work:work(m.seat)}));
    });
  }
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
  // IDEA-160, D4: the Flight ability of whoever flies the ship: on the Calico the one who sits at the helm now, elsewhere the
  // pilot's seat. The default Crew counts like a chosen one. → 0, 1 (minor) or 2 (major).
  function helmSkill(shipId=selectedShip()?.id){
    const roster=root.BCMCalicoVoyageCore?.rosterFor?.(shipId)||[],id=sessions.get(shipId)?.helmCrewId?.();
    const seat=Math.max(0,roster.findIndex(m=>id?m.id===id:m.post==="pilot"));
    const people=root.BCMCrewCore?.crewAboard?.(shipId)?.players;
    return root.BCMHoldLife?.postSkill?.(people?.find(p=>p?.shipSeat===seat),"helm")||0;
  }
  // BUG-089 (owner 24.12.2026): the pilot sent to a repair left the helm empty for good, and the ship stood still without
  // a word. Asked for thrust with nobody at the helm, the pilot walks back by himself; anything else is said aloud.
  const PILOT_WALK_MS=4000,recalls=new Map();
  function helmStatus(shipId=selectedShip()?.id,{now=root.performance.now(),english=false,deckOpen=false,peek=false}={}){
    const say=(ru,en)=>english?en:ru,no=(reason,text)=>({ready:false,reason,text});
    if(helmThrustAllowed(shipId)){recalls.delete(shipId);return {ready:true,reason:null,text:""};}
    const D=damage(shipId),session=sessions.get(shipId);
    if(!D||!session?.pilotForHelm)return no("unknown",say("Штурвал недоступен","The helm is not available"));
    if((D.systemPower?.("helm")??1)<=0){
      const b=D.breakerStatus?.("helm");
      return no("power",b?.tripped||b?.flooded?say("Штурвал залит водой · откачай мостик и включи автомат","The helm is flooded · pump the bridge and reset the breaker"):
        say("Штурвал без питания · почини штурвал или реактор","The helm has no power · repair the helm or the reactor"));
    }
    const pilot=session.pilotForHelm(D);
    if(!pilot.id){
      recalls.delete(shipId);
      return pilot.reason==="down"?no("down",say("Пилот без сознания · помоги ему на палубе","The pilot is unconscious · help him on the deck")):
        no("busy",say("Пилот занят в трюме","The pilot is busy in the hold"));
    }
    // An open deck shows the real walk; there the player leads the pilot.
    if(deckOpen){recalls.delete(shipId);return no("deck",say("Пилот не у штурвала","The pilot is not at the helm"));}
    let call=recalls.get(shipId);
    // The strategy only looks at the helm before an order; the pilot is called when the ship has to move.
    if(peek&&!call)return no("away",say("Пилот не у штурвала","The pilot is not at the helm"));
    if(!call||call.id!==pilot.id){call={id:pilot.id,at:now+PILOT_WALK_MS};recalls.set(shipId,call);}
    if(now>=call.at&&session.setPhysicalHelm(pilot.id,D)){recalls.delete(shipId);return {ready:true,reason:null,text:""};}
    return no("walking",say("Пилот идёт к штурвалу · ","The pilot walks to the helm · ")+Math.max(1,Math.ceil((call.at-now)/1000))+say(" с"," s"));
  }
  /** The way out of a wrecked save: the hull is refitted and the pilot is back at the helm. */
  function refit(shipId=selectedShip()?.id){
    const D=damage(shipId);if(!D?.refit)return false;
    D.refit();helmThrustAllowed(shipId);recalls.delete(shipId);
    const session=sessions.get(shipId),pilot=session?.pilotForHelm?.(D)?.id;
    if(pilot)session.setPhysicalHelm(pilot,D);
    return true;
  }
  /** BUG-116: the unconscious pilot gets up; helmStatus then walks him to the helm. */
  function aidPilot(shipId=selectedShip()?.id){
    const D=damage(shipId);if(!D||!sessions.get(shipId)?.aidPilot?.(D))return false;
    D.save?.();recalls.delete(shipId);return true;
  }
  function damageIdle(preflightActive = false) {
    const rt = runtime();
    return rt?.damageClockActive === false && (rt.running || preflightActive === true);
  }
  callParty();
  root.BCMCalicoVoyageHost = Object.freeze({ holdCrew, setHoldPlayers, sector, openWarp, takeHelm, damage, bindDamage, damageIdle, selectedShip, postLabel, bindSession, helmThrustAllowed, helmStatus, helmSkill, refit, aidPilot, setLedCrew, running:()=>!!runtime()?.running });
})(typeof window !== "undefined" ? window : globalThis);
