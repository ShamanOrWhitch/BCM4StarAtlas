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
  // The teller: one record of the owner's story, and in it the seconds of every line (heard and written down 29.12.2026, tools/voice-cut).
  function teller(url, lines, base, make) {
    var a = null, S = { name: null, to: 0, last: -1, still: 0 };
    function audio() { if (a || !url) return a; try { a = make ? make() : new root.Audio(); a.preload = "auto"; a.src = url; if (root.BCMGameAudio && root.BCMGameAudio.register) root.BCMGameAudio.register(a, "tale-teller"); } catch (e) { a = null; } return a; }
    function hush(x) { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent("bcm:tape-near", { detail: x })); }
    function stop() { if (!S.name) return; S.name = null; try { a.pause(); } catch (e) { /* no matter */ } hush(0); }
    return {
      ready: function () { return !!url; }, load: function () { return !!audio(); }, stop: stop, line: function () { return S.name; }, at: function () { return S.name ? a.currentTime + base - lines[S.name][0] : 0; },
      say: function (name) {
        var l = lines[name]; if (!l || !audio()) return false; var g = root.BCMGameAudio, x = g && g.volume ? Number(g.volume()) : NaN;
        try { a.volume = isFinite(x) ? Math.min(1, x * 1.6) : 0.9; if (g && g.isMuted) a.muted = !!g.isMuted(a); a.currentTime = l[0] - base; S.name = name; S.to = l[1] - base; S.last = -1; S.still = 0; var p = a.play(); if (p && p.catch) p.catch(function () { if (S.name === name) stop(); }); } catch (e) { S.name = null; return false; } hush(0.8); return true;
      },
      step: function (dt) { if (!S.name) return; var t = a.currentTime; if (t >= S.to || a.ended) { stop(); return; } S.still = t !== S.last ? 0 : S.still + dt; S.last = t; if (S.still > 4) stop(); }
    };
  }
  // Chapter zero, "0 глава", the voice without music.
  var ZERO = { file: "tale-teller.mp3", from: 93.4, to: 160.4, lines: { zero: [93.4, 136.9], cut: [142.4, 160.2], lamp: [93.5, 97.5], paper: [97.5, 102.5], search: [102.5, 107.4], ray1: [107.4, 110], ray2: [110, 113], ticket: [121.1, 123.4], contest: [129, 131.5], torn: [131.5, 134.7], mine: [134.7, 136.9], perron: [136.9, 160.2] } };
  /** A record of the owner that leads the scene: a line is asked for and sounds when its hour has come; a record with music may have pieces
   *  without words (beds), which go round while the player is late. Two players of one file, so that a change is a soft one.
   *  lines: name → [from, to] seconds of the record, beds: name → [from, to]. */
  function narrator(url, lines, beds, make) {
    var two = [], S = { name: null, bed: null, from: 0, to: 0, on: 0, last: -1, still: 0, dead: false }, g = root.BCMGameAudio;
    function pair() { if (two.length || !url) return two.length; try { for (var i = 0; i < 2; i += 1) { var a = make ? make() : new root.Audio(); a.preload = "auto"; a.src = url; a.volume = 0; if (g && g.register) g.register(a, "tale-ride-" + i); two.push({ a: a, v: 0, want: 0 }); } } catch (e) { two = []; } return two.length; }
    function hush(x) { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent("bcm:tape-near", { detail: x })); }
    function open(from, to) {
      if (!pair() || S.dead) return false; var now = two[S.on], here = !now.a.paused && now.want ? now.a.currentTime : -9; S.from = from; S.to = to; S.last = -1; S.still = 0; if (Math.abs(here - from) < 0.7) return true;
      now.want = 0; S.on = 1 - S.on; var n = two[S.on]; n.want = 1; try { n.a.currentTime = from; if (g && g.isMuted) n.a.muted = !!g.isMuted(n.a); var p = n.a.play(); if (p && p.catch) p.catch(function () { S.dead = true; stop(); }); } catch (e) { S.dead = true; return false; } hush(1); return true;
    }
    function stop() { S.name = S.bed = null; two.forEach(function (x) { x.want = 0; }); hush(0); }
    return {
      state: S, stop: stop, line: function () { return S.name; }, at: function () { return S.name && two.length ? two[S.on].a.currentTime - S.from : 0; },
      // Is it really heard? Then nothing has to be written over the picture.
      heard: function () { return !!(two.length && !S.dead && !(g && g.isMuted && g.isMuted(two[S.on].a)) && !(g && g.volume && Number(g.volume()) === 0)); },
      say: function (name) { var l = lines[name]; if (!l || !open(l[0], l[1])) return false; two[S.on].want = 1; S.name = name; S.bed = S.next = null; return true; },
      bed: function (name) { var b = beds[name]; if (S.bed === name && !S.name || !b) return; if (S.name) { S.next = name; return; } if (open(b[0], b[1])) S.bed = name; },
      step: function (dt) {
        if (!two.length) return; var x = g && g.volume ? Number(g.volume()) : NaN, v = isFinite(x) ? Math.min(1, x * 1.6) : 0.9;
        two.forEach(function (p) { p.v += Math.max(-dt * 1.4, Math.min(dt * 2.2, p.want - p.v)); try { p.a.volume = Math.max(0, Math.min(1, p.v * v)); if (!p.want && p.v <= 0.001 && !p.a.paused) p.a.pause(); } catch (e) { /* gone */ } });
        if (!S.name && !S.bed) return; var t = two[S.on].a.currentTime; S.still = t !== S.last ? 0 : S.still + dt; S.last = t; if (S.still > 6) { S.dead = true; stop(); return; }
        if (t < S.to - 0.05 && !two[S.on].a.ended) return; if (S.name) { S.name = null; var b = S.next || "dark"; S.bed = S.next = null; if (beds[b] && open(beds[b][0], beds[b][1])) S.bed = b; else two[S.on].want = 0; } else { var l = beds[S.bed]; two[S.on].want = 0; S.from = -99; open(l[0], l[1]); }
      }
    };
  }
  // The finished song of the owner with its music ("Девочка (dub) Коля маню в конце", seconds 20.9 to 105.6). In the early stem he sang "big careful beasts"; in all the later
  // records they are "big guard beasts", and the owner heard the difference at once (31.12.2026).
  var RIDE = { file: "tale-ride-1.mp3", from: 0, to: 84.7, beds: {}, lines: { beasts: [0.1, 15.5], low: [15.6, 26.6], hare: [26.7, 37.4], sack: [37.45, 43.2], inside: [43.2, 68.1], dark: [68.2, 74.2], carries: [75.1, 84.2] }, tumble: [1.2, 5.0, 14.9, 15.7, 24.9] };
  // The owner has many finished takes of it (31.12.2026: "we may use several variations by chance"): each ride one of them is taken. tumble: when in the line "inside" the sack
  // shuts, is lifted, is out of the train, rolls over, opens.
  var RIDES = [RIDE, { file: "tale-ride-2.mp3", from: 0, to: 91.3, beds: {}, lines: { beasts: [0.1, 18.7], low: [18.8, 29.9], hare: [29.9, 42.4], sack: [42.5, 48.6], inside: [48.6, 74.0], dark: [74.1, 79.8], carries: [79.9, 91.1] }, tumble: [1.4, 6.1, 14.8, 15.6, 25.4] },
    { file: "tale-ride-3.mp3", from: 0, to: 131.2, beds: {}, lines: { beasts: [0.2, 24.1], low: [24.1, 40.2], hare: [40.2, 58.6], sack: [58.7, 65.0], inside: [65.1, 97.8], dark: [97.9, 113.6], carries: [114.4, 131.0] }, tumble: [1.6, 7.8, 19.5, 20.3, 32.7] }];
  /* The carriage as the owner sings it himself ("девочка dub story", seconds 55 to 159.4, with his own music): the people and their papers, the ticket warm as a
     palm, the inspectors, "are you going where you want to go", the smile, and on he went (the owner, 31.12.2026: "this text is in the song already, let him sing").
     ASK, SHOW, GO: when in the line about the inspectors he asks, she shows, he goes on. */
  var CAR = { file: "tale-car.mp3", beds: {}, lines: { papers: [0, 59.6], guards: [60.2, 104.1] }, ASK: 21.0, SHOW: 30.6, GO: 42.6, WALK: 8.0 };
  root.BCMTaleVoice = { CAR: CAR, RIDE: RIDE, RIDES: RIDES, narrator: narrator, teller: teller, ZERO: ZERO, build: build, FILE: FILE, FROM: FROM, LASTS: LASTS };
})(typeof window !== "undefined" ? window : globalThis);
