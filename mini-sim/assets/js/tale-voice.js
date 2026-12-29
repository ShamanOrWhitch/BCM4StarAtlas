/* The voice of the tale (the owner, 29.12.2026: "Вставить голос"). Their own record, chapter zero, the voice without music, from 0:46.1 to 1:13.4.
 * The sound leads: the mouths, the lines at the foot and the camera ask it what time it is. The music of the game steps back while it sounds.
 * Without the file everything goes as before, in silence; muting the game and the streamer mode silence it like any other track.
 * root.BCMTaleVoice.build(url) → { ready, start, stop, step, time }. */
(function (root) {
  "use strict";
  var FILE = "tale-choir.mp3", FROM = 46.1, LASTS = 27.3, FADE = 0.7;
  function build(url, make) {
    var a = null, S = { on: false, left: 0, last: 0, still: 0 };
    function audio() { if (a || !url) return a; try { a = make ? make() : new root.Audio(); a.preload = "auto"; a.src = url; a.loop = false; if (root.BCMGameAudio && root.BCMGameAudio.register) root.BCMGameAudio.register(a, "tale-voice"); } catch (e) { a = null; } return a; }
    // As loud as the player has set the game, but over the music, for these are words.
    function loud() { var g = root.BCMGameAudio, x = g && g.volume ? Number(g.volume()) : NaN; return isFinite(x) ? Math.min(1, x * 1.6) : 0.9; }
    // The same way the music steps back near a tape player.
    function hush(x) { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent("bcm:tape-near", { detail: x })); }
    function end() { if (!S.on) return; S.on = false; S.left = 0; try { a.pause(); a.currentTime = 0; } catch (e) { /* it has gone already */ } hush(0); }
    return {
      load: function () { return !!audio(); },
      ready: function () { return !!url; },
      start: function (volume) { if (!audio()) return false; S.on = true; S.left = 0; S.last = 0; S.still = 0; try { a.currentTime = 0; a.volume = Math.max(0, Math.min(1, volume === undefined ? loud() : volume)); if (root.BCMGameAudio && root.BCMGameAudio.isMuted) a.muted = !!root.BCMGameAudio.isMuted(a); var p = a.play(); if (p && p.catch) p.catch(end); } catch (e) { end(); return false; } hush(0.92); return true; },
      // Skipped by the player: it does not break off, it goes away.
      stop: function () { if (S.on && !S.left) S.left = FADE; },
      step: function (dt) {
        if (!S.on) return; if (S.left > 0) { S.left -= dt; try { a.volume = Math.max(0, Math.min(a.volume, S.left / FADE)); } catch (e) { /* no matter */ } if (S.left <= 0) { end(); return; } }
        if (a.ended || a.currentTime >= LASTS + 0.4) { end(); return; }
        // A record that does not come along (no net, a broken file) must not hold the music down.
        S.still = a.currentTime > S.last ? 0 : S.still + dt; S.last = a.currentTime; if (S.still > 4) end();
      },
      // Seconds of the song now, or null when it does not sound.
      time: function () { return S.on && a && !a.paused && a.currentTime > 0 ? a.currentTime : null; },
      dispose: function () { end(); a = null; }
    };
  }
  root.BCMTaleVoice = { build: build, FILE: FILE, FROM: FROM, LASTS: LASTS };
})(typeof window !== "undefined" ? window : globalThis);
