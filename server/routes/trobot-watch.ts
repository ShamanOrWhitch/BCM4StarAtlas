import { state } from "../trobot/tools/watch.mjs";

/** Shows whether the alarm clock goes, and the open half of its key. Nothing secret. */
export default function trobotWatchState() {
  return new Response(JSON.stringify(state), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
