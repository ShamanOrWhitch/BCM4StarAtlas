import { useEffect, useState, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { AppChrome } from "@/components/app-chrome";
import { CrewBay } from "@/components/crew/bay";
import { ShipsPage } from "@/routes/ships";
import { MarketPage } from "@/routes/market";
import { WalletPage } from "@/routes/wallet";
import "../styles.css";

type Tab = "crew" | "map" | "ships" | "market" | "wallet";

// BUG-052: the map's own address. An old #/map link is turned into #/sectors at once, before the site's script (which
// waits for the Mini-Sim to load) would hide Galia and open the Warp map instead.
if (typeof window !== "undefined" && /^#\/map/.test(window.location.hash)) {
  window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/sectors");
}

function tabFromHash(): Tab {
  const hash = window.location.hash.replace(/^#/, "") || "/";
  if (hash.startsWith("/sectors") || hash.startsWith("/map")) return "map";
  if (hash.startsWith("/ships")) return "ships";
  if (hash.startsWith("/market")) return "market";
  if (hash.startsWith("/wallet")) return "wallet";
  return "crew";
}

function MapTab() {
  const [View, setView] = useState<ComponentType | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void import("@/routes/map")
      .then((mod) => {
        if (alive) setView(() => mod.MapPage);
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "map.js не загрузился");
      });
    return () => {
      alive = false;
    };
  }, []);
  // The map has a header of its own.
  if (View) return <div className="h-dvh"><View /></div>;
  return (
    <AppChrome current="map" kicker="Galia · карта" title="Карта">
      {error ? (
        <p className="p-6 text-sm text-muted">
          Карта не загрузилась ({error}). Файл map.js должен лежать в той же папке, что и app.js. Меню сверху работает.
        </p>
      ) : (
        <p className="p-6 text-sm text-muted">Карта откроется по запросу, без автокручения.</p>
      )}
    </AppChrome>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>(tabFromHash);
  useEffect(() => {
    const onHash = () => {
      // A #/map typed by hand: the site's script has hidden Galia; take the map back to its own address and show Galia.
      if (/^#\/map/.test(window.location.hash)) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/sectors");
        const app = document.getElementById("galia-app");
        if (app) app.style.display = "";
      }
      setTab(tabFromHash());
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  if (tab === "map") return <MapTab />;
  if (typeof document !== "undefined") {
    const fallback = document.getElementById("galia-sage-fallback");
    if (fallback) fallback.style.display = "none";
  }
  if (tab === "ships") return <ShipsPage />;
  if (tab === "market") return <MarketPage />;
  if (tab === "wallet") return <WalletPage />;
  return <CrewBay />;
}

let opened = false;
/** Called by entry.ts. The parts may ask for app.js once more under another address: the desk is opened only once. */
export function openDesk(): void {
  if (opened) return;
  opened = true;
  const root = document.getElementById("galia-app") || document.getElementById("galia-root");
  if (root) createRoot(root).render(<Shell />);
}
