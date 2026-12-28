import { type ReactNode } from "react";
import { Play } from "lucide-react";
import { AppNav, type DeskTab } from "@/components/app-nav";
import { launchPlay } from "@/lib/galia-play";

/** On the site the round home button of the theme lies over the upper left corner: the title stands beside it. */
export function AppChrome({
  current,
  kicker,
  title,
  actions,
  children,
}: {
  current: DeskTab;
  kicker: string;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const site = typeof window !== "undefined" && !!window.GALIA_WP;
  // On the site only the page scrolls (styles.css, .desk-scroll); the map alone keeps the height of the screen.
  const inPage = site && current !== "map";
  return (
    <div className={`flex flex-col bg-bg text-fg ${inPage ? "desk-in-page min-h-dvh" : "h-dvh"}`}>
      <header className={`flex h-14 shrink-0 items-center gap-2 border-b border-line bg-bg pr-3 md:h-16 md:pr-6 ${inPage ? "sticky top-0 z-20" : ""} ${site ? "pl-[4.5rem]" : "pl-3 md:pl-6"}`}>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[10px] tracking-[0.22em] text-brass uppercase">{kicker}</p>
          <h1 className="truncate font-display text-lg font-semibold leading-tight md:text-2xl">{title}</h1>
        </div>
        {actions}
        <button
          type="button"
          onClick={() => launchPlay()}
          className="flex h-11 items-center gap-2 rounded-lg border border-brass-dim bg-surface-2 px-3 font-display text-sm text-fg"
        >
          <Play className="size-4 text-brass" />
          <span className="hidden md:inline">Играть</span>
        </button>
        <div className="hidden md:block">
          <AppNav current={current} />
        </div>
      </header>
      <div className={inPage ? "flex-1" : "min-h-0 flex-1 overflow-hidden"}>{children}</div>
      <div className={`shrink-0 md:hidden ${inPage ? "sticky bottom-0 z-20" : ""}`}>
        <AppNav current={current} variant="dock" />
      </div>
    </div>
  );
}
