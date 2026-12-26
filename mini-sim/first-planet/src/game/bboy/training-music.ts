/** IDEA-064: one lazy audio element for the hall; no playlist preloading. */
export type TrainingTrack = { name: string; url: string };
export function trainingTracks(value: unknown): TrainingTrack[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item): TrainingTrack[] => {
    const url = typeof item?.url === "string" ? item.url.trim() : "";
    if (!/\.mp3(?:[?#].*)?$/i.test(url) || seen.has(url)) return [];
    seen.add(url);
    return [{ name: String(item.name || url.split("/").pop()).replace(/\.mp3$/i, ""), url }];
  });
}
export function createTrainingChannel(makeAudio: (url: string) => HTMLAudioElement) {
  let audio: HTMLAudioElement | null = null, url = "", volume = .42;
  function dispose() {
    if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); }
    audio = null;
  }
  return {
    select(next: string) { if (url !== next) { dispose(); url = next; } },
    play(playTrack: (a: HTMLAudioElement) => void) {
      if (!url) return;
      if (!audio) { audio = makeAudio(url); audio.preload = "none"; audio.loop = true; audio.volume = volume; }
      playTrack(audio);
    },
    pause() { audio?.pause(); },
    /** What is sounding now and where in the file; null while the track is stopped or still loading. */
    playing() { return audio && !audio.paused && !audio.ended && audio.readyState >= 2 ? { url, time: audio.currentTime, duration: audio.duration } : null; },
    setVolume(level: number) { volume = level; if (audio) audio.volume = level; },
    setMuted(muted: boolean) { if (audio) audio.muted = muted; },
    dispose,
  };
}
