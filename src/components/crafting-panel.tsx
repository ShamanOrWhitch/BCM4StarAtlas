import { useState } from "react";
import { craftNeeds, type CraftHoldings } from "@/lib/crafting-holdings";
import { loadCrafting, loadCraftWallet } from "@/lib/desk";
import type { CraftSnapshot } from "@/lib/crafting-core";
import type { MarketSnap } from "@/lib/desk-types";
import { estimateCraft } from "@/lib/crafting-cost";
import { displayAmount } from "@/lib/crafting-format";

export function CraftingPanel({ market }: { market: MarketSnap | null }) {
  const [data, setData] = useState<CraftSnapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [network, setNetwork] = useState("");
  const [holdings,setHoldings]=useState<CraftHoldings|null>(null);
  const [walletBusy,setWalletBusy]=useState(false);
  const [walletError,setWalletError]=useState("");
  const refreshWallet=async()=>{
    setWalletBusy(true);setWalletError("");setHoldings(null);
    try {
      const owner=localStorage.getItem("galia-owner");
      if(!owner)throw new Error("Сначала укажите публичный адрес в Сейфе Galia.");
      const result=await loadCraftWallet({data:{owner}});
      if(localStorage.getItem("galia-owner")!==result.owner)throw new Error("Адрес изменился; обновите баланс.");
      setHoldings(result);
    } catch(e){setWalletError(e instanceof Error?e.message:"Баланс недоступен");}
    finally{setWalletBusy(false);}
  };
  const networkAtlas = network.trim() !== "" && Number.isFinite(Number(network)) && Number(network) >= 0 ? Number(network) : null;
  const fmt = (v: number | null) => v === null ? "—" : v.toLocaleString("ru-RU", { maximumSignificantDigits: 9 }) + " ATLAS";
  const names = new Map([...(market?.resources ?? []), ...(market?.ships ?? [])].map(r => [r.mint, r.name]));
  const name = (mint: string) => names.get(mint) ?? mint;
  const download=()=>{
    if(!data)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="starbased-recipes-"+data.slot+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const load = async () => {
    setBusy(true); setError("");
    try { setData(await loadCrafting()); } catch (e) { setError(e instanceof Error ? e.message : "RPC недоступен"); }
    finally { setBusy(false); }
  };
  return <section className="rounded-lg border border-line bg-surface p-3">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-display text-lg">Производство · SAGE Starbased</h2>
      <button type="button" disabled={busy} onClick={() => void load()} className="rounded-lg border border-brass px-3 py-2">{busy ? "Загрузка…" : "Загрузить рецепты"}</button>
    </div>
    <div className="flex flex-wrap items-center gap-2 my-2"><button type="button" disabled={walletBusy} onClick={()=>void refreshWallet()} className="rounded border border-line px-3 py-2">{walletBusy?"Чтение…":"Проверить материалы в кошельке"}</button>{holdings&&<span className="text-sm text-muted">{holdings.owner.slice(0,4)}…{holdings.owner.slice(-4)} · {new Date(holdings.at).toLocaleTimeString()} · только токены на адресе</span>}</div>
    {walletError&&<p role="alert" className="text-danger">{walletError}</p>}
    <p className="text-sm text-muted">Только чтение Mainnet. Количества на один цикл. Ничего не подписывается.</p>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {data && <>
      <p className="text-sm text-muted">{data.recipes.length} рецептов · slot {data.slot} · {new Date(data.at).toLocaleString()} {data.stale ? "· устаревший снимок" : ""}</p>
      {data.warning && <p role="alert">{data.warning}</p>}
      <button type="button" onClick={download} className="rounded border border-line px-3 py-2">Скачать полный JSON · {data.recipes.length}</button>
      <input className="my-2 w-full rounded border border-line bg-surface p-2" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск рецепта или mint"/>
      <label className="my-2 block text-sm">Оценка сетевых комиссий одного цикла, ATLAS (необязательно; неизвестно, если пусто)<input type="number" min="0" step="any" value={network} onChange={e=>setNetwork(e.target.value)} className="ml-2 rounded border border-line bg-surface p-2"/></label>
      <p className="text-sm text-muted">Оценка по лучшим котировкам, без гарантии глубины стакана; инструменты не расходуются. Выручка до комиссий продажи. Без сетевой оценки показывается только известная часть.</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr><th>Рецепт</th><th>Расход</th><th>Инструменты</th><th>Выход</th><th>Сбор</th><th>Наличие / нехватка</th><th>Время</th><th>Сырьё</th><th>Себестоимость партии</th><th>За единицу</th><th>Купить / продать выход</th></tr></thead>
        <tbody>{data.recipes.filter(r => [r.name,r.address,...r.outputs.map(i=>name(i.mint))].join(" ").toLowerCase().includes(query.toLowerCase())).map(r => {
          const list = (items: typeof r.inputs) => items.map((i, index) => <div key={index} title={i.mint}>{name(i.mint)} × {displayAmount(i.amount,data.decimals[i.mint])}</div>);
          const needs=craftNeeds(r,data,holdings);
          const cost = estimateCraft(r,data,market,networkAtlas);
          const feeMint = r.feeRecipient ? data.feeMints[r.feeRecipient] : undefined;
          return <tr className="border-t border-line align-top" key={r.address}><td className="p-2"><a href={"https://explorer.solana.com/address/"+r.address} target="_blank" rel="noreferrer">{r.name || r.address}</a></td><td className="p-2">{list(r.inputs)}</td><td className="p-2">{list(r.tools)}</td><td className="p-2">{r.outputs.length ? list(r.outputs) : <span className="text-muted">Нет товарного выхода</span>}</td><td className="p-2">{r.feeRecipient ? displayAmount(r.feeAmount,feeMint ? data.decimals[feeMint] : undefined) + " " + (feeMint ? name(feeMint) : "неизвестный mint") : "0"}</td><td className="p-2">{holdings ? <><div>{needs.ready===true?"Хватает на цикл":needs.ready===false?"Не хватает":"Неизвестен mint сбора"}</div>{needs.rows.map(i=><div key={i.mint} title={i.mint}>{name(i.mint)}: есть {displayAmount(i.owned??"0",data.decimals[i.mint])}; не хватает {displayAmount(i.deficit??"0",data.decimals[i.mint])}</div>)}</> : "Баланс не загружен"}</td><td className="p-2">{r.duration} с</td><td className="p-2">{fmt(cost.materials)}</td><td className="p-2">{cost.total === null ? <>Известно: {fmt(cost.subtotal)}<br/>Полная: —</> : fmt(cost.total)}</td><td className="p-2">{fmt(cost.unit)}</td><td className="p-2">{fmt(cost.buyOutput)} / {fmt(cost.sellOutput)}</td></tr>;
        })}</tbody>
      </table></div>
    </>}
  </section>;
}
