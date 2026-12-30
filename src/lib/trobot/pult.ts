import type { Volume } from "./chart";
/**
 * The remote control of the owner's own Trobot. It lives on the owner's computer (localhost: every computer calls itself so, nobody can come in by it from outside) together with its
 * key; the site never sees the key and cannot reach the server. A small window of the Trobot itself, opened from here and
 * allowed by the owner there, passes on the few deeds of its own list (ui/pult.js in ShamanOrWhitch/TRoBot).
 */
export type Purse = { POLIS: number; ATLAS: number; USDC: number; sol?: number };
export type PlanStep = { ratio: number; from: string; to: string; amount: number } | null;
export type RobotDeal = { t: number; state: string; from: string; to: string; give: number; gave?: number; got?: number; get: number; sol?: number };
export type RobotMove = { t: number; kind: string; POLIS: number; ATLAS: number; USDC: number };
export type RobotView = {
  broken?: string;
  address: string | null;
  on: boolean;
  since: number;
  note: string | null;
  purse: Purse | null;
  worth: number | null;
  back: boolean;
  proved: number;
  moves: RobotMove[];
  given: [number, number, number];
  looked: number;
  looks: number;
  told?: { canal?: CanalNow | null } | null;
  plan: { up: PlanStep; down: PlanStep } | null;
  order: RobotDeal | null;
  list: RobotDeal[];
  count: number;
};
export type PultView = { address: string | null; robot: RobotView | null; cabinet: { config: Config | null } | null; purse: Purse | null; stay: { POLIS: number; ATLAS: number }; tx?: string; trial?: Trial; best?: { config: Config }; volumes?: Volume[] };
/** least: the smallest exchange as a part of all the tokens; mid: the owner's own middle of the grid. Without them the Trobot decides. */
export type Config = { mode: string; step: number; shape?: string; least?: number | null; mid?: number | null; canal?: number; bars?: number };
export type CanalNow = { low: number; high: number; part: number; bars: number; side: number };
export type Trial = { up: PlanStep; down: PlanStep; year: { times: number; swaps: number } | null; was: { times: number; swaps: number } | null };
type Answer = { trobot: "answer"; id: number; data?: PultView; error?: string; wait?: "allow" | "door" };

export const PULT = "http://localhost:8377";
/** The desk for everybody lives on the site: play money, live prices. */
export const DESK = "https://walkingyog.com/trobot/";
const HOME = "galia-trobot-home";
/**
 * The way to a Trobot of one's own computer is shown only in the browser of its owner (29.12.2026: "it shows my address to
 * everyone it meets"). It is remembered once it was asked for: on 30.12.2026 I made it forget, and the owner lost the way to
 * their real tokens. No address is written on the page. ?trobot=off takes the way out.
 */
export function atHome(): boolean {
  try {
    const asked = new URLSearchParams(window.location.search).get("trobot");
    if (asked === "home") localStorage.setItem(HOME, "1");
    if (asked === "off") localStorage.setItem(HOME, "0");
    return localStorage.getItem(HOME) === "1";
  } catch {
    return false;
  }
}

/** Chosen by the button in the Safe. */
export function rememberHome(): void {
  try {
    localStorage.setItem(HOME, "1");
  } catch {
    /* no memory */
  }
}

export class Pult {
  private win: Window | null = null;
  private last = 0;
  private asked = new Map<number, (answer: Answer) => void>();
  constructor(private readonly onHello: () => void) {
    window.addEventListener("message", this.hear);
  }
  stop() {
    window.removeEventListener("message", this.hear);
  }
  get ready() {
    return !!this.win && !this.win.closed;
  }
  /** The page lets the window go. The Trobot itself hears nothing of it and works on. */
  close() {
    if (this.win && !this.win.closed) this.win.close();
    this.win = null;
  }
  /** Only from a press: a browser opens no window by itself. */
  open(): boolean {
    const win = window.open(`${PULT}/pult`, "trobot-pult", "popup,width=460,height=460");
    win?.focus();
    return !!win;
  }
  private hear = (event: MessageEvent) => {
    if (event.origin !== PULT || !event.source) return;
    const data = event.data as { trobot?: string } | null;
    if (data?.trobot === "hello") {
      const fresh = this.win !== event.source;
      this.win = event.source as Window;
      if (fresh) this.onHello();
    } else if (data?.trobot === "answer") {
      const answer = data as Answer;
      this.asked.get(answer.id)?.(answer);
    }
  };
  ask(deed: string, more: Record<string, unknown> = {}): Promise<Answer> {
    const win = this.win;
    if (!win || win.closed) return Promise.reject(new Error("Окно Тробота закрыто"));
    this.last += 1;
    const id = this.last;
    return new Promise((ok, fail) => {
      const clock = window.setTimeout(() => {
        this.asked.delete(id);
        fail(new Error("Тробот молчит. Проверь его окно"));
      }, deed === "look" ? 9_000 : 90_000);
      this.asked.set(id, (answer) => {
        window.clearTimeout(clock);
        this.asked.delete(id);
        ok(answer);
      });
      win.postMessage({ ...more, trobot: "ask", id, do: deed }, PULT);
    });
  }
}
