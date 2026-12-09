/** IDEA-054a: a single terminal session, independent of the board and tower capture. Time is active simulation seconds. */
export type TerminalDifficulty = "easy" | "medium" | "hard";
export type WaveResult = "success" | "arrived";
export type WaveState = {
  waveTimer: number;
  waveTarget: number;
  waveRooms: number;
  waveResult: WaveResult | null;
  wavePending: boolean;
  wavePaused: boolean;
};
const targets: Record<TerminalDifficulty, number> = { easy: 3, medium: 4, hard: 5 };
export function createWave(difficulty: TerminalDifficulty = "easy"): WaveState {
  return { waveTimer: 599, waveTarget: targets[difficulty] ?? 3, waveRooms: 0, waveResult: null, wavePending: false, wavePaused: false };
}
function finish(w: WaveState, result: WaveResult): WaveResult {
  w.waveResult = result;
  w.wavePending = true;
  return result;
}
/** Returns the one transition event, never a repeated result. */
export function advanceWave(w: WaveState, dt: number): WaveResult | null {
  if (w.wavePaused || w.wavePending || w.waveResult || !Number.isFinite(dt) || dt <= 0) return null;
  w.waveTimer = Math.max(0, w.waveTimer - dt);
  if (w.waveTimer <= 1e-8) { w.waveTimer = 0; return finish(w, "arrived"); }
  return null;
}
/** A cleared gate counts once. Restarting a board cannot farm the same room. */
export function recordWaveRooms(w: WaveState, rooms: number): WaveResult | null {
  if (w.waveResult || w.wavePaused || w.wavePending) return null;
  w.waveRooms = Math.min(w.waveTarget, Math.max(w.waveRooms, rooms));
  if (w.waveRooms >= w.waveTarget && w.waveTimer > 0) return finish(w, "success");
  return null;
}
export function dismissWave(w: WaveState) { w.wavePending = false; }
export function formatWaveTime(seconds: number): string {
  const n = Math.max(0, Math.ceil(seconds - 1e-8));
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
