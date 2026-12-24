/*
 * Orbis: fly by tilting the phone, as in space (O1). Same axes, dead zone, full angle and gain as
 * tiltLook() in assets/js/mini-sim.js; scripts/orbis-tilt.test.mjs holds the two together.
 * Leaning sideways turns; the tilt that pitches the space ship up raises the nose here.
 */
const DEAD = 3;
const FULL = 24;
const GAIN = 0.55;
const SMOOTH = 0.14;
const CALIBRATE_MS = 1000;
const MIN_SAMPLES = 8;

export type TiltStatus = "off" | "calibrating" | "on" | "denied" | "no-sensor";
type OrientationApi = { requestPermission?: () => Promise<string> };

const shape = (v: number) => (Math.abs(v) <= DEAD ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - DEAD) / (FULL - DEAD)) * GAIN);

export function createFlightTilt(win: Window, onStatus: (status: TiltStatus) => void = () => {}) {
  let status: TiltStatus = "off", bound = false, ready = false, samples = 0, sumB = 0, sumG = 0;
  let b = 0, g = 0, zeroB = 0, zeroG = 0, zeroAngle = 0, turnedOn = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const set = (next: TiltStatus) => { status = next; onStatus(next); };
  const angleNow = () => {
    const raw = typeof win.screen?.orientation?.angle === "number" ? win.screen.orientation.angle : typeof win.orientation === "number" ? win.orientation : 90;
    return ((raw % 360) + 360) % 360;
  };
  const listen = (event: DeviceOrientationEvent) => {
    if (typeof event.beta !== "number") return; // a browser without the sensor sends one empty event
    const nextG = event.gamma ?? 0;
    if (ready) { b += (event.beta - b) * SMOOTH; g += (nextG - g) * SMOOTH; }
    else { b = event.beta; g = nextG; ready = true; }
    if (status === "calibrating") { sumB += b; sumG += g; samples++; }
  };
  const release = () => {
    turnedOn++; // a permission answer that arrives after this is ignored
    clearTimeout(timer);
    if (bound) win.removeEventListener("deviceorientation", listen, true);
    bound = ready = false;
  };
  /** The way the phone is held during this second becomes level flight. */
  const calibrate = () => {
    clearTimeout(timer);
    samples = sumB = sumG = 0;
    zeroAngle = angleNow();
    set("calibrating");
    timer = setTimeout(() => {
      if (!ready) { release(); set("no-sensor"); return; }
      zeroB = samples >= MIN_SAMPLES ? sumB / samples : b;
      zeroG = samples >= MIN_SAMPLES ? sumG / samples : g;
      set("on");
    }, CALIBRATE_MS);
  };
  const off = () => { release(); set("off"); };
  const on = async () => {
    const mine = ++turnedOn;
    const api = (win as unknown as { DeviceOrientationEvent?: OrientationApi }).DeviceOrientationEvent;
    if (!api) { set("no-sensor"); return; }
    if (typeof api.requestPermission === "function") {
      const answer = await api.requestPermission().catch(() => "denied");
      if (mine !== turnedOn) return;
      if (answer !== "granted") { set("denied"); return; }
    }
    if (!bound) { win.addEventListener("deviceorientation", listen, true); bound = true; }
    calibrate();
  };

  return {
    status: () => status,
    /** The TILT button: on (and level the phone), or off. */
    toggle: () => (status === "on" || status === "calibrating" ? off() : on()),
    /** Leaving Orbis: stop listening without touching the screen that is going away. */
    dispose: release,
    /** Turn (right +) and nose (up +), or null while tilt does not fly. */
    read(): { yaw: number; pitch: number } | null {
      if (status !== "on") return null;
      const angle = angleNow();
      if (angle !== zeroAngle) { calibrate(); return null; } // the screen turned: the old level means another pose
      const beta = b - zeroB, gamma = g - zeroG;
      const [side, up] = angle === 90 ? [-beta, -gamma] : angle === 270 ? [beta, gamma] : angle === 180 ? [-gamma, -beta] : [gamma, beta];
      return { yaw: shape(side), pitch: shape(up) };
    },
  };
}

export const TILT_LABEL: Record<TiltStatus, string> = { off: "TILT", calibrating: "Держи ровно…", on: "TILT вкл", denied: "TILT: нет доступа", "no-sensor": "TILT: нет датчика" };
