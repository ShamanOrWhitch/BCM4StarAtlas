import { useState } from "react";
import { loadSageShipStats } from "@/lib/desk";
import type { SageShipSnapshot } from "@/lib/sage-ship-core";
const labels:Record<string,string>={subwarpSpeed:"Скорость subwarp",warpSpeed:"Скорость warp",maxWarpDistance:"Макс. дистанция warp",warpCoolDown:"Пауза warp",subwarpFuelConsumptionRate:"Расход subwarp",warpFuelConsumptionRate:"Расход warp",planetExitFuelAmount:"Выход с планеты · топливо",cargoCapacity:"Трюм",fuelCapacity:"Бак",ammoCapacity:"Боезапас",ammoConsumptionRate:"Расход боеприпасов",foodConsumptionRate:"Расход еды",miningRate:"Добыча",upgradeRate:"Улучшение станции",cargoTransferRate:"Перенос груза",tractorBeamGatherRate:"Тракторный луч",crew:"Экипаж",respawnTime:"Возрождение",scanCoolDown:"Пауза сканирования",sduPerScan:"SDU за скан",scanCost:"Расход сканирования"};
export function SageShipPanel({mint}:{mint:string}){
 const [snap,setSnap]=useState<SageShipSnapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const load=async()=>{setBusy(true);setError("");try{setSnap(await loadSageShipStats());}catch(e){setError(e instanceof Error?e.message:"RPC недоступен");}finally{setBusy(false);}};
 const row=snap?.ships.find(s=>s.mint===mint);
 return <section className="rounded-lg border border-line bg-surface p-3">
 <div className="flex flex-wrap gap-3 items-center"><h2 className="font-display text-lg">Характеристики SAGE Mainnet</h2><button type="button" disabled={busy} onClick={()=>void load()} className="rounded border border-line px-3 py-2">{busy?"Чтение…":"Загрузить характеристики"}</button></div>
 {error&&<p role="alert" className="text-danger">{error}</p>}
 {snap&&<p className="text-sm text-muted">slot {snap.slot} · {snap.ships.length} моделей · {new Date(snap.at).toLocaleString()} {snap.stale?"· устаревший снимок":""}</p>}
 {snap&&!row&&<p>У данного mint нет действующей записи Ship.</p>}
 {row&&<><a className="text-sm underline" href={"https://explorer.solana.com/address/"+row.address} target="_blank" rel="noreferrer">Официальная запись {row.name}</a><dl className="grid grid-cols-2 gap-2 text-sm">{Object.entries({...row.movement,...row.cargo,...row.misc}).map(([k,v])=><div key={k}><dt className="text-muted">{labels[k]??k}</dt><dd className="font-mono">{String(v)}</dd></div>)}</dl><p className="text-sm text-muted">Сырые значения SAGE; масштаб скорости и нормирование расходов ещё не применены. Масса, HP, щиты и броня в этом контракте не опубликованы.</p></>}
 </section>;
}
