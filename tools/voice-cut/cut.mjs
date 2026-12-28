// The owner cuts a piece of their own record for the game:
//   node tools/voice-cut/cut.mjs            the voice of the children's scene → mini-sim/assets/tale-choir.mp3
//   node tools/voice-cut/cut.mjs --dry      only counts, writes nothing
//   node tools/voice-cut/cut.mjs "record.wav" 46.1 73.4 mini-sim/assets/name.mp3 [kbit]
// The record is only read. Out comes a light one: one channel, 48 kHz, 96 kbit/s, with soft edges.
import { openSync, readSync, closeSync, writeFileSync, existsSync } from "node:fs"; import { fileURLToPath, pathToFileURL } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url)), args = process.argv.slice(2), dry = args.includes("--dry"), [file = "G:/remaster/Alternative ShamanOrWitch/0 глава Stems/0 Lead Vocals.wav", from = "46.1", to = "73.4", out = root + "mini-sim/assets/tale-choir.mp3", rate = "96"] = args.filter((x) => x !== "--dry");
const lame = process.env.LAMEJS || "D:/claude-temp/lame/node_modules/@breezystack/lamejs/dist/lamejs.js"; if (!existsSync(file)) throw Error("Нет записи: " + file); if (!existsSync(lame)) throw Error("Нет кодировщика: npm i @breezystack/lamejs, затем LAMEJS=путь");
export function piece(name, a, b) {
  const h = openSync(name, "r"), head = Buffer.alloc(1 << 16); readSync(h, head, 0, head.length, 0); if (head.toString("latin1", 0, 4) !== "RIFF") throw Error("Нужен WAV"); let o = 12, F = null;
  for (;;) { const id = head.toString("latin1", o, o + 4), n = head.readUInt32LE(o + 4); if (id === "fmt ") F = { c: head.readUInt16LE(o + 10), sr: head.readUInt32LE(o + 12), bits: head.readUInt16LE(o + 22) }; if (id === "data") { o += 8; break; } o += 8 + n + (n & 1); if (o > head.length - 8) throw Error("Не вижу звука в файле"); }
  if (F.bits !== 16) throw Error("Нужен WAV 16 бит, а здесь " + F.bits); const al = F.c * 2, n = Math.floor((b - a) * F.sr), d = Buffer.alloc(n * al), got = readSync(h, d, 0, d.length, o + Math.floor(a * F.sr) * al); closeSync(h); const m = new Float32Array(Math.floor(got / al)); let top = 0;
  for (let i = 0; i < m.length; i += 1) { let s = 0; for (let c = 0; c < F.c; c += 1) s += d.readInt16LE((i * F.c + c) * 2); m[i] = s / F.c / 32768; top = Math.max(top, Math.abs(m[i])); }
  const gain = top > 0 ? Math.min(4, 0.89 / top) : 1, edge = Math.round(F.sr * 0.03), tail = Math.round(F.sr * 0.25), pcm = new Int16Array(m.length); for (let i = 0; i < m.length; i += 1) pcm[i] = Math.round(m[i] * gain * Math.min(1, i / edge) * Math.min(1, (m.length - i) / tail) * 32767); return { pcm, sr: F.sr, gain };
}
const { Mp3Encoder } = await import(pathToFileURL(lame)), p = piece(file, +from, +to), e = new Mp3Encoder(1, p.sr, +rate), parts = []; for (let i = 0; i < p.pcm.length; i += 1152) { const b = e.encodeBuffer(p.pcm.subarray(i, i + 1152)); if (b.length) parts.push(Buffer.from(b)); } parts.push(Buffer.from(e.flush())); const mp3 = Buffer.concat(parts);
if (process.env.CUT_HAND) globalThis.CUT = mp3; console.log(`${(p.pcm.length / p.sr).toFixed(1)} с, ${Math.round(mp3.length / 1024)} КБ, громкость ×${p.gain.toFixed(2)}`); if (!dry) { writeFileSync(out, mp3); console.log("Готово: " + out); }
