import { watch } from "../trobot/tools/watch.mjs";

/**
 * The alarm clock of the play robots at walkingyog.com/trobot/. Runs only on
 * Render: the seed is made up there (render.yaml, generateValue), so anywhere
 * else this does nothing.
 */
export default function trobotWatch() {
  if (process.env.RENDER !== "true") return;
  watch({ seed: process.env.TROBOT_SEED, self: process.env.RENDER_EXTERNAL_URL });
}
