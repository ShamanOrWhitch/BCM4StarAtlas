/* A 3D figure made from the picture of the Crew NFT itself (owner 26.12.2026, IDEA-160: "take the picture of every
   person and work from it; our meshes are at most a frame").
   Every picture of one race and sex has the same pose and camera, so one set of joints per body fits them all.
   The outline is cut into limbs, each limb is blown up into a round closed solid that turns about its joint, and the
   picture is its skin. What the picture does not show is worked out from it: cloth under an arm is filled from its
   edges, the back continues the colours of the sides, without the face and the badge. Where the owner's videos of the
   real game show a back (BACKS below), it is drawn after them; the other backs are a guess.
   Pure numbers: no DOM, no THREE. build() takes RGBA pixels and returns meshes and one atlas. */
(function (root) {
  "use strict";

  // [x, y] in per cent of the whole card (1536 × 1920). R is the person's right hand: the left side of the picture.
  // look: -1 for the bodies that turn the face to the left of the picture. head: centre, chin; sh, el, wr, tip: the arm; hip, kn, an, toe: the leg. r: thickness of [head, chest, arm, leg].
  const BODIES = {
    "ustur 1": { head: [49, 13.5], chin: 19.5, r: [6, 8, 3.3, 5], R: { sh: [35.7, 22.5], el: [32, 38.6], wr: [27.5, 53.5], tip: [29, 61], hip: [43.4, 52], kn: [40, 68], an: [36.8, 90], toe: [36.3, 96] }, L: { sh: [61, 22], el: [63.5, 37.7], wr: [69, 53], tip: [66.4, 59.6], hip: [55.5, 52], kn: [58.2, 67.5], an: [58.8, 88.6], toe: [66.4, 93] } },
    "ustur 2": { look: -1, head: [47.8, 12.5], chin: 19, r: [6.5, 12, 4.6, 6], skirt: [[55, 50], [55, 70], 4.6], R: { sh: [29.7, 23], el: [25.3, 40.5], wr: [25.9, 56], tip: [27.5, 68.5], hip: [44, 49], kn: [40.7, 73], an: [36.3, 88.6], toe: [37.4, 95.6] }, L: { sh: [67, 22], el: [70.3, 40], wr: [74.1, 56], tip: [73, 66.5], hip: [58.2, 49], kn: [62.6, 72], an: [59.3, 86.8], toe: [72.5, 91.6] } },
    "human male": { head: [48.9, 11], chin: 17, nose: [51.6, 13.4, 1.1], r: [6, 8.5, 3.2, 5], R: { sh: [36.8, 22], el: [33, 37.7], wr: [34.6, 49], tip: [36.8, 57], hip: [45, 49], kn: [41.2, 72], an: [39, 87.7], toe: [39, 94.7] }, L: { sh: [60.4, 21.5], el: [63.2, 37], wr: [65, 50.4], tip: [64.8, 56.6], hip: [56, 49], kn: [57.1, 71], an: [58.2, 85.5], toe: [68.6, 90] } },
    "human female": { head: [48.9, 10], chin: 16.5, nose: [51.6, 13.6, .9], r: [6.2, 7.5, 2.9, 5], R: { sh: [38.5, 22.8], el: [35.2, 37.7], wr: [36.3, 48.7], tip: [39, 56.6], hip: [44, 50], kn: [40.1, 72.8], an: [37.9, 89.5], toe: [37.4, 96] }, L: { sh: [59.3, 22.8], el: [63.2, 36.4], wr: [64.3, 47.4], tip: [64.8, 54.4], hip: [56, 50], kn: [57.7, 71], an: [59.3, 85.5], toe: [68.6, 90.4] } },
    "sogmian male": { head: [50.5, 11.8], chin: 19, r: [6.3, 9, 3.4, 5.2], R: { sh: [36.8, 23.7], el: [33.6, 38.6], wr: [34.1, 50], tip: [36.8, 57.5], hip: [44.5, 51.8], kn: [39.6, 72.8], an: [37.9, 88.6], toe: [37.4, 94.3] }, L: { sh: [60.4, 23.7], el: [65.4, 37.7], wr: [68.6, 51], tip: [69, 57.5], hip: [56, 51.8], kn: [59.9, 72.8], an: [61, 87.7], toe: [67, 94.3] } },
    "sogmian female": { head: [47.3, 12.7], chin: 19.5, r: [6.2, 8, 3, 5], R: { sh: [36.8, 26.3], el: [36.1, 38.6], wr: [35.7, 51.8], tip: [36.8, 61.4], hip: [45.6, 49], kn: [40.7, 70.2], an: [36, 89.5], toe: [36, 95.2] }, L: { sh: [57.1, 27], el: [59.9, 36], wr: [58.4, 45.6], tip: [59.9, 50], hip: [57.1, 49], kn: [57.1, 70], an: [59.3, 86], toe: [65.9, 91.2] } },
    "mierese male": { look: -1, tails: "head", head: [48.7, 12.7], chin: 19.5, r: [5.4, 7, 2.6, 4.2], R: { sh: [39.6, 27.2], el: [37.4, 38.6], wr: [36.3, 50.4], tip: [38.5, 58.3], hip: [45.6, 52.6], kn: [42.3, 72.8], an: [39, 90.4], toe: [38.3, 97.4] }, L: { sh: [58.8, 26.3], el: [62, 38.6], wr: [63.7, 49.6], tip: [63.2, 57.5], hip: [55.5, 52.6], kn: [57.1, 72], an: [58.2, 86], toe: [65.4, 93.9] } },
    "mierese female": { tails: "head", head: [49.7, 12.3], chin: 18.5, r: [5.4, 6, 2.1, 4], R: { sh: [40.7, 27.2], el: [40.5, 39.5], wr: [39.8, 50.4], tip: [40.5, 60.5], hip: [47.3, 52.6], kn: [43.4, 69.3], an: [41.2, 84.2], toe: [40.9, 90.4] }, L: { sh: [57.7, 27.2], el: [60.4, 37.7], wr: [62.6, 46.5], tip: [63.2, 54], hip: [55.5, 52.6], kn: [54.4, 72], an: [53, 86.8], toe: [56, 94.7] } },
    "high male": { head: [47.8, 22], chin: 32, nose: [57, 26, 4], r: [12, 14, 5, 6], skirt: [[52, 64], [52, 90], 5.5], R: { sh: [29.7, 39], el: [24.2, 55], wr: [24.2, 68.4], tip: [27.5, 80.7], hip: [38.5, 66.7], kn: [37.4, 77.2], an: [35.7, 86.4], toe: [35.2, 91.2] }, L: { sh: [67.5, 38], el: [71.4, 55], wr: [70.8, 66.7], tip: [69.2, 78.5], hip: [61.5, 66.7], kn: [63.2, 76.3], an: [62.6, 85], toe: [68, 88.2] } },
    "high female": { head: [50.5, 21], chin: 32, nose: [58, 26.5, 4], r: [12, 13, 4.4, 5], skirt: [[51, 66], [51, 84], 13], R: { sh: [32.5, 36.8], el: [27.5, 52.6], wr: [25.9, 69.3], tip: [28, 80.7], hip: [41.8, 66.7], kn: [37.4, 78], an: [35.2, 87.7], toe: [35.2, 91.7] }, L: { sh: [65.9, 36.8], el: [70.8, 49], wr: [70.8, 56], tip: [68.6, 66.7], hip: [59.3, 66.7], kn: [63.7, 77], an: [64.8, 86], toe: [66.4, 88.6] } },
    "profound male": { tails: "hip", head: [48.9, 20.6], chin: 31, nose: [55, 26, 4], r: [11, 11, 4.4, 5.5], R: { sh: [34.6, 39.5], el: [29.7, 52.6], wr: [27, 65.8], tip: [30.3, 77.6], hip: [43.4, 65.8], kn: [40.7, 77], an: [37.4, 88.6], toe: [36.8, 93.4] }, L: { sh: [63.2, 38.6], el: [67, 52.6], wr: [69.2, 66.7], tip: [68, 75.4], hip: [57.7, 65.8], kn: [58.2, 77], an: [59.3, 87.7], toe: [63.2, 91.7] } },
    "profound female": { tails: "hip", head: [48.9, 22], chin: 33, nose: [53.5, 26.5, 4], r: [11, 10, 4.2, 5], skirt: [[51.5, 64], [51.5, 88], 6], R: { sh: [34.6, 40.4], el: [27.5, 53.5], wr: [26.4, 67.5], tip: [30.3, 79], hip: [41.8, 65], kn: [37.4, 77], an: [37.4, 87.7], toe: [36.3, 92.5] }, L: { sh: [62.6, 40.4], el: [68.6, 50.9], wr: [65.9, 57.9], tip: [63.7, 64.5], hip: [56, 65], kn: [59.3, 76.3], an: [60.4, 86.8], toe: [62.6, 91.2] } }
  };

  /* Backs seen in the owner's videos (mini-sim/REFERENCES.md lists the seconds), by the number of the Suit on the NFT; a human
     has no Suit, there it is the number of the Body.
     x: -1…1 from the spine to the shoulder, y: 0 at the root of the neck, 1 at the waist; everything is the same on both sides.
     lines: [ink, thickness, points…]; fills: { ink, edge: [half width, y]…, rise: how far it stands out, per cent of the card }.
     glow: the bright stripes of that very suit; cord, seam, pale: lines lighter, nearly black, cream; sleeve: the colour of
     the shoulders; pack: the dark cloth of the suit; plate: the armour of the arms. */
  const PIPED = { lines: [
    ["cord", .022, [.42, .09], [.2, .21], [.09, .36], [.06, .52]], ["cord", .022, [.52, .13], [.3, .24], [.17, .38], [.13, .5]], ["cord", .02, [0, .05], [.1, .16], [.04, .3]],
    ["cord", .02, [.44, .1], [.92, .2]], ["cord", .02, [.18, .23], [.5, .38]], ["cord", .02, [.32, .53], [.66, .6], [.8, .92]],
    ["glow", .055, [.94, .24], [.44, .41]], ["glow", .034, [.44, .41], [.31, .54], [.2, .8], [.12, .96], [0, 1.01]], ["glow", .03, [.1, 1], [.36, 1.05], [.62, 1.14]], ["glow", .035, [0, -.02], [0, .035]]] };
  const PLATED = { fills: [{ ink: "plate", edge: [[1.3, -.1], [1.3, .5], [.9, .56], [0, .5]], rise: .5 }], tiles: 1.5, lines: [["seam", .024, [.95, .02], [0, .42]], ["seam", .024, [.2, 0], [1, .42]], ["seam", .02, [1, .3], [.45, .56]], ["seam", .02, [0, .02], [0, .4]], ["seam", .03, [0, .48], [.9, .55], [1.3, .48]]] };
  // A hood lying on the shoulder blades, two straps that meet under it, a belt.
  const HOODED = { fills: [{ ink: "collar", edge: [[.6, -.06], [.78, .03], [.6, .16], [.24, .31], [0, .38]], rise: 2.4 }, { ink: "dark", edge: [[.26, -.06], [.3, 0], [.12, .06], [0, .07]], rise: -.8 }],
    lines: [["seam", .026, [.8, .03], [.62, .17], [.25, .325], [0, .395]], ["seam", .014, [.56, .06], [.34, .17], [0, .29]], ["cord", .02, [0, .36], [.1, .46], [.05, .56]], ["cord", .018, [.75, .42], [.3, .5]]] };
  // The colour of the shoulders runs down the spine in a wedge, a light badge under the neck.
  const WEDGE = { fills: [{ ink: "sleeve", edge: [[1.3, -.1], [1.3, .1], [.62, .18], [.27, .3], [.16, .5], [0, .72]], rise: .4 }, { ink: "pale", edge: [[0, .03], [.12, .06], [.14, .11], [.07, .15], [0, .17]] }],
    lines: [["seam", .014, [1.2, .115], [.63, .19], [.28, .31], [.17, .5], [.01, .72]], ["cord", .014, [.74, .24], [.44, .38], [.36, .56], [.33, .72]]] };
  // A soft pack with a flap, two buckles and straps over the shoulders.
  const PACKED = { fills: [{ ink: "pack", edge: [[.4, .03], [.56, .06], [.64, .13], [.64, .52], [.54, .58]], rise: 4.6 }, { ink: "sleeve", edge: [[.38, .31], [.42, .33], [.42, .49], [.38, .52]], rise: 1.2 }],
    lines: [["seam", .02, [0, .26], [.63, .23]], ["cord", .034, [.3, .05], [.3, .3]], ["cord", .05, [.6, .1], [.84, -.04]], ["cord", .035, [.64, .5], [1.05, .42]], ["seam", .018, [.5, .05], [.65, .13], [.65, .52], [.54, .59], [0, .59]]] };
  // Light angles on the shoulder blades and a wedge with a bar over the belt.
  const ANGLED = { fills: [{ ink: "pale", edge: [[0, .1], [.1, .17], [0, .26]] }], lines: [["pale", .03, [.32, .03], [.74, .16], [.58, .3]], ["pale", .034, [.13, .62], [.3, .8], [.44, .99]], ["pale", .026, [0, .82], [.3, .81]], ["pale", .022, [.36, .6], [.62, .86]]] };
  // No video of it: only the cut of the cloth, a yoke, a seam along the spine and the shoulder blades.
  const TAILORED = { lines: [["fold", .016, [0, .17], [.55, .19], [1.1, .13]], ["fold", .013, [0, .17], [0, .97]], ["fold", .013, [.62, .2], [.46, .6], [.52, .98]]] };
  const BACKS = { 161: PIPED, 367: PIPED, 911: PIPED, 698: PLATED, 220: HOODED, 1027: HOODED, 219: WEDGE, 522: WEDGE, 1015: WEDGE, 525: WEDGE, 1031: WEDGE, 1032: WEDGE,
    635: PACKED, 446: PACKED, 655: PACKED, 576: ANGLED, 1044: ANGLED };

  /* How deep a body is (owner 26.12.2026: "the volume of the head must be of a normal size, you flatten it"). The picture shows
     no depth, so it comes from anatomy. chest: [place on the back chart, to the front, to the back], shares of the height;
     skull: the same from the crown 0 to the chin 1, shares of the full depth; a race scales both. */
  const CHEST = [[-.2, .036, .046], [0, .046, .062], [.18, .066, .076], [.38, .076, .076], [.62, .07, .062], [.8, .064, .06], [1.02, .062, .078], [1.25, .056, .062], [1.6, .04, .04]];
  const BELLY = [[-.2, .06, .075], [0, .075, .095], [.2, .1, .115], [.5, .135, .12], [.8, .14, .115], [1.05, .115, .125], [1.3, .09, .11], [1.7, .06, .07]];
  const SKULL = [[-.3, .3, .3], [0, .42, .5], [.1, .72, .8], [.25, .92, .97], [.45, 1, 1], [.65, 1, .92], [.85, .93, .74], [1, .8, .6], [1.25, .5, .52], [1.6, .46, .5]];
  // head: to the front and to the back, in half widths of the head; limb: thickness of a limb front to back in its half width.
  const FORM = { human: { torso: CHEST, scale: 1, head: [1.14, 1.3], limb: 1.18 }, ustur: { torso: CHEST, scale: 1.02, head: [1.2, 1.25], limb: 1.12 }, sogmian: { torso: CHEST, scale: 1.03, head: [1.12, 1.35], limb: 1.15 },
    mierese: { torso: CHEST, scale: .84, head: [1.12, 1.3], limb: 1.15 }, high: { torso: BELLY, scale: 1.05, head: [.86, .86], limb: 1.1 }, profound: { torso: BELLY, scale: .88, head: [.9, .88], limb: 1.1 } };
  /* The head is a skull of its own, the same on both sides, turned the way the face looks on the card (owner 26.12.2026: "some
     general understanding of the head"). Per cent of the card, the same for every NFT of that body, so a new wallet needs nothing.
     turn: degrees, + to the right of the picture; eyes, nose, mouth, chin: heights; crown: where a head without a hat begins. */
  const FACES = {
    "ustur 1": { turn: -27, crown: 8.3, eyes: 13, nose: 15, mouth: 17.5, chin: 19.3 }, "ustur 2": { turn: -27, crown: 7.4, eyes: 10.8, nose: 14, mouth: 16, chin: 18.6 },
    "human male": { turn: 25, crown: 4.6, eyes: 11.2, nose: 13.4, mouth: 14.8, chin: 16.9 }, "human female": { turn: 24, crown: 4.8, eyes: 11, nose: 13.3, mouth: 14.7, chin: 17 },
    "sogmian male": { turn: 27, crown: 6.8, eyes: 13, nose: 15.4, mouth: 16.6, chin: 19 }, "sogmian female": { turn: 24, crown: 8.1, eyes: 14.2, nose: 16, mouth: 17.3, chin: 19.4 },
    "mierese male": { turn: -22, crown: 7.6, eyes: 13.8, nose: 15.6, mouth: 17.2, chin: 19.2 }, "mierese female": { turn: -7, crown: 7.6, eyes: 12.9, nose: 14.7, mouth: 16.1, chin: 18.5 },
    "high male": { turn: 27, crown: 12.6, eyes: 21, nose: 25.3, mouth: 27.8, chin: 32 }, "high female": { turn: 26, crown: 12, eyes: 22, nose: 25.8, mouth: 28, chin: 31.8 },
    "profound male": { turn: 27, crown: 12.8, eyes: 22, nose: 25.4, mouth: 27.6, chin: 31 }, "profound female": { turn: 20, crown: 14.8, eyes: 22, nose: 25.8, mouth: 27.4, chin: 31 }
  };
  /* What stands out of a face or lies in: [height: a name above or [name, per cent lower], to the side 0…1, half width, half height
     in per cent of the card, how far, in half widths of the head]. jaw: width, front and back of the chin against the head. */
  const FEATURES = {
    human: { jaw: [.56, .97, .12], neck: .56, list: [["nose", 0, .12, .75, .2], [["nose", -1.3], 0, .1, 1, .1], ["eyes", .4, .17, .75, -.1], [["eyes", -1.2], .3, .34, .55, .045], [["eyes", 1.5], .62, .2, .9, .035], ["mouth", 0, .26, .62, .06], [["chin", -.5], 0, .22, .7, .07]] },
    ustur: { jaw: [.6, 1, .16], neck: .58, list: [["nose", 0, .24, 2, .14], ["mouth", 0, .3, 1.4, .12], ["eyes", .5, .2, .7, -.07], [["eyes", -1.6], .4, .5, .8, .07]] },
    sogmian: { jaw: [.5, 1, .12], neck: .56, list: [["nose", 0, .18, 1.6, .1], ["eyes", .5, .2, .9, -.08], [["eyes", -2.6], 0, .55, 1.4, .12], ["mouth", 0, .24, .6, .08], [["chin", -.5], 0, .2, .8, .07]] },
    mierese: { jaw: [.5, .95, .12], neck: .42, list: [["eyes", .52, .26, 1.1, .11], ["nose", 0, .14, .7, .08], ["mouth", 0, .24, .55, .06], [["chin", -.5], 0, .2, .7, .05], [["eyes", 1.9], .5, .22, .8, -.05]] },
    punaab: { jaw: [.74, .8, .7], neck: .62, list: [[["nose", .6], 0, .3, 2.3, .4], ["nose", 0, .13, 1, .12], ["eyes", .46, .17, 1.4, -.05], [["eyes", -2.6], .3, .4, 1.5, .05]] }
  };
  /* Skirts, per cent of the card. gap: where the background shows between the legs of a body in trousers; if it is all cloth
     there, the body wears a skirt. hem: its lower edge from the left of the picture to the right; the back hangs along a
     straight line between its two ends. A second cut is tried when the first one is not on the card. */
  const DRESSES = {
    // An open coat: the front parts over the leg.
    "ustur 2": [{ top: 50, gap: [67.6, 70, 69.4, 78], hem: [[28, 80], [32, 83.5], [44, 81.5], [48.6, 82], [49.8, 56], [58.4, 56], [60, 82], [70, 82.5]] }],
    "sogmian female": [{ top: 50, gap: [45, 60, 57, 70], hem: [[35, 66.5], [38, 68], [42, 72], [44, 74.8], [52, 76.6], [58, 78.2], [63, 79.4]] }],
    "high female": [{ top: 61, gap: [65.5, 80, 67.2, 81.8], hem: [[26, 84.5], [34, 86], [43, 87], [58, 87], [62, 85], [71, 84.5]] }],
    "profound female": [{ top: 57, gap: [51.4, 78.2, 53.2, 80.5], hem: [[29, 83], [41, 83.5], [43, 82], [46, 85], [55, 85], [59, 80], [61, 72], [67, 72]] },
      { top: 57, gap: [32, 72, 46, 80], hem: [[29, 85], [36, 86.3], [42, 85.6], [46, 83], [50, 78], [53.5, 71.5], [56, 70], [67, 71.5]] }]
  };
  const hemAt = (hem, x) => { if (x <= hem[0][0]) return hem[0][1]; for (let i = 1; i < hem.length; i++) if (x <= hem[i][0]) { const a = hem[i - 1], b = hem[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return hem[hem.length - 1][1]; };
  const along = (table, v, n) => { if (v <= table[0][0]) return table[0][n]; for (let i = 1; i < table.length; i++) if (v <= table[i][0]) { const a = table[i - 1], b = table[i], t = (v - a[0]) / (b[0] - a[0]), e = t * t * (3 - 2 * t); return a[n] + (b[n] - a[n]) * e; } return table[table.length - 1][n]; };

  function bodyFor(species, sex) {
    const s = String(species || "").toLowerCase(), f = /female/i.test(String(sex || ""));
    if (s.includes("ustur")) return /2/.test(String(sex || "")) ? "ustur 2" : "ustur 1";
    const race = s.includes("high") ? "high" : s.includes("punaab") || s.includes("profound") ? "profound" : s.includes("sogmian") ? "sogmian" : s.includes("mierese") ? "mierese" : "human";
    return race + (f ? " female" : " male");
  }

  // The grid of the outline; one per cent of the card's height is H / 100 cells.
  const W = 256, H = 320, BODY_STEP = 4, HEAD_STEP = 5, PAGE_W = 410, PAGE_H = 512;

  /* Fills the holes of a picture from their edges (push-pull): half the size until nothing is empty, then back up. */
  function fill(rgb, weight, w, h) {
    if (w < 2 && h < 2) return;
    const w2 = Math.max(1, w + 1 >> 1), h2 = Math.max(1, h + 1 >> 1), small = new Float32Array(w2 * h2 * 3), sw = new Float32Array(w2 * h2);
    let holes = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, k = (y >> 1) * w2 + (x >> 1), a = weight[i];
      if (a < 1) holes = true;
      if (a) { sw[k] += a; for (let c = 0; c < 3; c++) small[k * 3 + c] += rgb[i * 3 + c] * a; }
    }
    if (!holes) return;
    for (let k = 0; k < sw.length; k++) if (sw[k]) { for (let c = 0; c < 3; c++) small[k * 3 + c] /= sw[k]; sw[k] = 1; }
    if (w2 < w || h2 < h) fill(small, sw, w2, h2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, a = weight[i]; if (a >= 1) continue;
      const fx = Math.max(0, Math.min(w2 - 1, x / 2 - .25)), fy = Math.max(0, Math.min(h2 - 1, y / 2 - .25)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(w2 - 1, x0 + 1), y1 = Math.min(h2 - 1, y0 + 1), u = fx - x0, v = fy - y0;
      for (let c = 0; c < 3; c++) {
        const s = (small[(y0 * w2 + x0) * 3 + c] * (1 - u) + small[(y0 * w2 + x1) * 3 + c] * u) * (1 - v) + (small[(y1 * w2 + x0) * 3 + c] * (1 - u) + small[(y1 * w2 + x1) * 3 + c] * u) * v;
        rgb[i * 3 + c] = rgb[i * 3 + c] * a + s * (1 - a);
      }
      weight[i] = 1;
    }
  }

  /** A box of the picture, averaged down to w × h, colours multiplied by alpha while they are averaged. */
  function shrink(px, pw, ph, box, w, h) {
    const rgb = new Float32Array(w * h * 3), alpha = new Float32Array(w * h), sx = (box[2] - box[0]) / w, sy = (box[3] - box[1]) / h;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = Math.floor(box[0] + x * sx), y0 = Math.floor(box[1] + y * sy), x1 = Math.max(x0 + 1, Math.floor(box[0] + (x + 1) * sx)), y1 = Math.max(y0 + 1, Math.floor(box[1] + (y + 1) * sy));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { n++; if (i < 0 || j < 0 || i >= pw || j >= ph) continue; const k = (j * pw + i) * 4, q = px[k + 3]; r += px[k] * q; g += px[k + 1] * q; b += px[k + 2] * q; a += q; }
      const i = y * w + x; alpha[i] = a / n / 255; if (a) { rgb[i * 3] = r / a; rgb[i * 3 + 1] = g / a; rgb[i * 3 + 2] = b / a; }
    }
    return { rgb, alpha };
  }

  // Distance to the nearest cell outside the mask, in cells (two sweeps, diagonals 1.41).
  function depthOf(mask) {
    const d = new Float32Array(W * H), D = Math.SQRT2;
    for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 1e4 : 0;
    const see = (i, x, y, dx, dy, c) => { const u = x + dx, v = y + dy, e = u < 0 || v < 0 || u >= W || v >= H ? c : d[v * W + u] + c; if (e < d[i]) d[i] = e; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (d[i]) { see(i, x, y, -1, 0, 1); see(i, x, y, 0, -1, 1); see(i, x, y, -1, -1, D); see(i, x, y, 1, -1, D); } }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; if (d[i]) { see(i, x, y, 1, 0, 1); see(i, x, y, 0, 1, 1); see(i, x, y, 1, 1, D); see(i, x, y, -1, 1, D); } }
    return d;
  }

  /* The round body over an outline: u'' = -2 with u = 0 on the edge, height √u. A strip gives a half circle. */
  function blow(mask, box) {
    const [x0, y0, x1, y1] = box, u = new Float32Array(W * H), turns = 90 + (Math.min(x1 - x0, y1 - y0) * 2 | 0);
    for (let t = 0; t < turns; t++) for (let odd = 0; odd < 2; odd++) for (let y = Math.max(1, y0); y <= Math.min(H - 2, y1); y++) for (let x = Math.max(1, x0) + (x0 + y + odd & 1); x <= Math.min(W - 2, x1); x += 2) {
      const i = y * W + x; if (mask[i]) u[i] += 1.85 * ((u[i - 1] + u[i + 1] + u[i - W] + u[i + W] + 2) / 4 - u[i]);
    }
    for (let i = 0; i < u.length; i++) u[i] = Math.sqrt(Math.max(0, u[i]));
    return u;
  }

  const near = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t); };

  function bonesOf(kind) {
    const B = BODIES[kind], at = (p) => [p[0] / 100 * W, p[1] / 100 * H], k = H / 100, [rh, rc, ra, rl] = B.r;
    const mid = (a, b, t = .5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const neck = [(B.R.sh[0] + B.L.sh[0]) / 2 * .5 + B.head[0] * .5, B.chin + .5], pelvis = mid(B.R.hip, B.L.hip);
    const chest = [(B.R.sh[0] + B.L.sh[0]) / 2, (B.R.sh[1] + B.L.sh[1]) / 2 + rc * .75];
    const wide = Math.abs(B.L.sh[0] - B.R.sh[0]) * .8 / 2 - ra;
    const list = [
      { name: "head", joint: neck, seg: [[mid(B.head, [B.head[0], B.chin], -.1), mid(B.head, [B.head[0], B.chin], .45)]], r: rh, deep: .95 },
      { name: "torso", joint: pelvis, seg: [[chest, pelvis], [[B.R.sh[0] + 5, B.R.sh[1] + 1], [B.L.sh[0] - 5, B.L.sh[1] + 1]], [neck, chest]], rs: [Math.min(rc, wide + 1), ra * .8, ra], r: rc, deep: .78 }
    ];
    if (B.skirt) list.push({ name: "skirt", parent: "torso", joint: pelvis, seg: [[B.skirt[0], B.skirt[1]]], r: B.skirt[2], deep: .5 });
    for (const S of ["R", "L"]) {
      const q = B[S];
      list.push({ name: "thigh_" + S, side: S, leg: 1, joint: q.hip, seg: [[q.hip, q.kn]], r: rl, deep: .95 });
      list.push({ name: "shin_" + S, side: S, leg: 1, parent: "thigh_" + S, joint: q.kn, seg: [[q.kn, q.an]], r: rl * .78, deep: 1 });
      list.push({ name: "foot_" + S, side: S, leg: 1, parent: "shin_" + S, joint: q.an, seg: [[mid(q.an, q.toe, .3), q.toe]], r: rl * .62, deep: 1 });
      list.push({ name: "upper_arm_" + S, side: S, arm: 1, joint: q.sh, seg: [[q.sh, q.el]], r: ra, deep: .95 });
      list.push({ name: "forearm_" + S, side: S, arm: 1, parent: "upper_arm_" + S, joint: q.el, seg: [[q.el, q.wr]], r: ra * .92, deep: 1 });
      list.push({ name: "hand_" + S, side: S, arm: 1, parent: "forearm_" + S, joint: q.wr, seg: [[mid(q.wr, q.tip, .35), mid(q.wr, q.tip, .8)]], r: ra * .95, deep: .8 });
    }
    for (const b of list) { b.joint = at(b.joint); b.seg = b.seg.map((s) => s.map(at)); b.rs = (b.rs || b.seg.map(() => b.r)).map((r) => r * k); b.r *= k; b.id = list.indexOf(b); }
    return { list, body: B, at, k };
  }

  /** px: RGBA of the whole card; w, h: its size. lite: the same person with a quarter of the triangles, for a crowd seen from afar. Returns { height, turn, parts, atlas, stray }, metres for a person `tall` high; turn: radians the face looks aside (the head part turned by -turn looks ahead). */
  function build(px, w, h, species, sex, tall = 1.8, suit = "", lite = false) {
    const kind = bodyFor(species, sex), { list, body, at, k } = bonesOf(kind);
    const { rgb, alpha } = shrink(px, w, h, [0, 0, w, h], W, H), face = FACES[kind], traits = FEATURES[/^(high|profound)/.test(kind) ? "punaab" : kind.split(" ")[0]];
    // The body is the piece the chest stands on. A drone or a halo is not part of it, nor is the soft shadow at the feet.
    const solid = new Uint8Array(W * H), stack = [], floor = Math.min(body.R.an[1], body.L.an[1]) / 100 * H;
    const hard = (i) => { const y = i / W | 0; if (y < floor) return alpha[i] > .5; return alpha[i] > .9; };
    const start = list[1].seg[0][0]; stack.push(Math.round(start[1]) * W + Math.round(start[0]));
    while (stack.length) { const i = stack.pop(); if (i < 0 || i >= W * H || solid[i] || !hard(i)) continue; solid[i] = 1; const x = i % W; if (x) stack.push(i - 1); if (x < W - 1) stack.push(i + 1); stack.push(i - W, i + W); }
    // A cloth hangs between the legs only if the picture has it there: below the hips the legs of the others stand apart.
    const covered = (x0, y0, x1, y1) => { let all = 0, there = 0; for (let y = Math.round(y0 * k); y <= y1 * k; y++) for (let x = Math.round(x0 * W / 100); x <= x1 * W / 100; x++) { all++; there += solid[y * W + x]; } return there / Math.max(1, all); };
    const dress = (DRESSES[kind] || []).find((q) => covered(...q.gap) > .97) || null, drop0 = list.findIndex((b) => b.name === "skirt");
    if (dress) { if (drop0 < 0) list.push({ name: "skirt", parent: "torso", joint: list[1].joint, seg: [[at([50, dress.top]), at([50, dress.top + 20])]], rs: [12 * k], r: 12 * k }); list.forEach((q, i) => { q.id = i; }); }
    else if (drop0 >= 0) {
      // No skirt: perhaps a strip of cloth in front of the legs.
      const strip = list[drop0], own = strip.r > 9 * k || kind === "profound female" ? null : [strip.seg[0], strip.r];
      const found = [own || [[at([51.5, 64]), at([51.5, 88])], 6 * k], [[at([53.6, 66]), at([51.6, 87])], 1.9 * k]].find(([[a, b], r]) => { let all = 0, there = 0; for (let y = Math.round(a[1] + (b[1] - a[1]) * .55); y <= b[1]; y++) for (let x = Math.round(a[0] - r * 1.5); x <= a[0] + r * 1.5; x++) if (near(x, y, a, b) < r * .75) { all++; there += solid[y * W + x]; } return there >= all * .9 && (r > 4 * k || /^high/.test(kind)); });
      if (found) { strip.seg = [found[0]]; strip.r = found[1]; strip.rs = [found[1]]; } else { list.splice(drop0, 1); list.forEach((q, i) => { q.id = i; }); }
    }
    const gownId = dress ? list.findIndex((b) => b.name === "skirt") : -1;
    // Whose cell it is: the bone nearest for its thickness.
    const loose = new Uint8Array(W * H), owner = new Int8Array(W * H).fill(-1), gap = (b, x, y) => { let g = 1e9; b.seg.forEach((s, n) => { g = Math.min(g, near(x, y, s[0], s[1]) / b.rs[n]); }); return g; };
    const chin = body.chin / 100 * H, crotch = Math.min(body.R.hip[1], body.L.hip[1]) / 100 * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!solid[i]) continue;
      let best = 1e9;
      for (const b of list) {
        if (b.name === "head" && y > chin + 2.5 * k) continue;
        if (b.leg && y < crotch) continue;
        const g = gap(b, x, y); if (g < best) { best = g; owner[i] = b.id; }
      }
      if (dress && (list[owner[i]].leg || owner[i] === 1 || owner[i] === gownId)) { const y2 = y / k; if (y2 >= dress.top && y2 <= hemAt(dress.hem, x / W * 100)) owner[i] = gownId; else if (owner[i] === gownId) { let g2 = 1e9; for (const b of list) if (b.leg || b.id === 1) { const g = gap(b, x, y); if (g < g2) { g2 = g; owner[i] = b.id; } } } }
      // The tails of the head hang beside the body on the card; they are made anew behind it.
      if (body.tails === "head" && best > (owner[i] === 0 ? 1.3 : /^(hand|foot)/.test(list[owner[i]].name) ? 1.8 : list[owner[i]].arm && list[owner[i]].side === (body.look ? "L" : "R") ? (String(suit) === "894" ? 1.35 : y > (body.L.sh[1] + 1) * k ? .92 : 1) : 1.35)) { owner[i] = -1; loose[i] = 1; }
    }
    const under = list.map((b) => !b.arm && b.name !== "head");
    // The neck and the collar around it are the trunk's: a ring that grows out of the shoulders, not lumps on the head.
    const throat = (face.chin - body.r[0] * .42) * k, headX = body.head[0] / 100 * W, chinX = headX + Math.sin(face.turn * Math.PI / 180) * body.r[0] * k * .9, wears = /^(human|sogmian|high|profound)/.test(kind), tufted = /^(high|profound)/.test(kind), puffs = kind === "profound female", device = new Uint8Array(W * H);
    if (wears) {
      const far = depthOf(solid), core = new Uint8Array(W * H), thinner = 2.1 * k; for (let i = 0; i < core.length; i++) core[i] = far[i] > thinner ? 0 : 1; const grown = depthOf(core), todo = [];
      for (let i = 0; i < W * H; i++) if (owner[i] === 0 && Math.abs(i % W - headX) > body.r[0] * k * 1.45) { device[i] = 1; todo.push(i); }
      while (todo.length) { const i = todo.pop(), x = i % W; for (const e of [i - 1, i + 1, i - W, i + W]) if (e > 0 && e < W * H && !device[e] && owner[e] === 0 && grown[e] > thinner && Math.abs(x - headX) > body.r[0] * k * .8) { device[e] = 1; todo.push(e); } }
    }
    const gadget = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < W && Y < H && (device[Y * W + X] === 1 || (wears && !tufted && Math.abs(x - headX) > body.r[0] * k * 1.45)); };
    const collar = (x, y) => y > throat && !gadget(x, y) && (!puffs || Math.abs(x - headX) < body.r[0] * k * .8) && (y > (face.chin + .15) * k || Math.abs(x - chinX) > body.r[0] * k * .72);
    // --- The skin: the picture; the same without arms and head; the back; the head from close by.
    const page = shrink(px, w, h, [0, 0, w, h], PAGE_W, PAGE_H), cell = (x, y) => Math.min(H - 1, y * H / PAGE_H | 0) * W + Math.min(W - 1, x * W / PAGE_W | 0);
    const front = page.rgb.slice(), below = page.rgb.slice(), fw = new Float32Array(PAGE_W * PAGE_H), bw = new Float32Array(PAGE_W * PAGE_H);
    for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) { const i = y * PAGE_W + x, o = owner[cell(x, y)], full = page.alpha[i] > .97 ? 1 : 0; fw[i] = o >= 0 || loose[cell(x, y)] ? full : 0; bw[i] = o >= 0 && (under[o] || (o === 0 && collar(x * W / PAGE_W, y * H / PAGE_H))) ? full : 0; }
    // An arm leaves a dark seam on the cloth beside it: keep two cells away from it.
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const o = owner[y * W + x]; if (o < 0 || under[o] || (o === 0 && y > throat)) continue; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const X = (x + u + .5) * PAGE_W / W | 0, Y = (y + v + .5) * PAGE_H / H | 0; bw[Y * PAGE_W + X] = 0; } }
    fill(front, fw, PAGE_W, PAGE_H); fill(below, bw, PAGE_W, PAGE_H);

    // The skin of legs under a skirt: what is seen of them below the hem goes on upwards.
    const bare = dress ? page.rgb.slice() : null; if (dress) { const w2 = new Float32Array(PAGE_W * PAGE_H); for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) { const c = cell(x, y), o = owner[c]; if (o >= 0 && list[o].leg && !(owner[Math.max(0, c - 2 * W)] === gownId)) w2[y * PAGE_W + x] = page.alpha[y * PAGE_W + x] > .97 ? 1 : 0; } fill(bare, w2, PAGE_W, PAGE_H); for (let i = 0; i < Math.round(dress.top / 100 * PAGE_H) * PAGE_W * 3; i++) bare[i] = below[i]; }
    // Thin cords leave crumbs behind: a piece under an eighth of the largest one goes.
    // spare: a small piece with a dozen such cells stays too, and stays whole.
    const tidy = (q, least = 8, floor2 = 0, spare = null) => {
      const mark = new Int32Array(W * H), sizes = [0], spared = [0]; let most = 0;
      for (let i = 0; i < W * H; i++) { if (!q.m[i] || mark[i]) continue; const id = sizes.length, todo = [i]; let n = 0, s = 0; mark[i] = id; while (todo.length) { const c = todo.pop(), x = c % W; n++; if (spare && spare(x, c / W | 0)) s++; for (const e of [x ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (e >= 0 && e < W * H && q.m[e] && !mark[e]) { mark[e] = id; todo.push(e); } } sizes.push(n); spared.push(s); most = Math.max(most, n); }
      q.box = [W, H, 0, 0]; for (let i = 0; i < W * H; i++) if (q.m[i]) { if (sizes[mark[i]] < (spared[mark[i]] >= 12 ? 12 : Math.max(most / least, floor2))) { q.m[i] = 0; continue; } const x = i % W, y = i / W | 0; q.box = [Math.min(q.box[0], x), Math.min(q.box[1], y), Math.max(q.box[2], x), Math.max(q.box[3], y)]; }
      return q;
    };
    // --- Outlines of the parts, with the overlap that keeps a joint closed when it bends.
    const chain = (a, b) => a.side === b.side && !!a.arm === !!b.arm && (a.parent === b.name || b.parent === a.name);
    const masks = list.map((b) => {
      const m = new Uint8Array(W * H), box = [W, H, 0, 0], wideAt = (p) => { let r = 0; for (let y = Math.max(0, p[1] - 1 | 0); y <= p[1] + 1; y++) { let l = 0, q = 0; const o = (x) => { const v = owner[y * W + x]; return v >= 0 && (list[v] === b || chain(list[v], b)); }; while (l < b.r * 1.8 && o(Math.round(p[0]) - l)) l++; while (q < b.r * 1.8 && o(Math.round(p[0]) + q)) q++; r = Math.max(r, Math.min(l, q)); } return Math.max(b.r * .5, r); };
      const cap = b.parent && b.parent !== "torso" ? wideAt(b.joint) : 0, kids = list.filter((c) => c.parent === b.name && c.name !== "skirt").map((c) => [c, wideAt(c.joint)]);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = owner[i]; if (o < 0) continue;
        let take = o === b.id;
        if (dress && o === gownId && b.leg) take = !b.name.startsWith("foot") && gap(b, x, y) < (b.name.startsWith("thigh") ? .74 : .8) && [-5, -3, 3, 5].every((e) => owner[i + e] !== -1 && (owner[i + e] === gownId || y > (hemAt(dress.hem, x / W * 100) - 3) * k));
        else if (!take && (b.name === "torso" || b.name.startsWith("thigh"))) take = list[o].name !== "head" ? gap(b, x, y) < .96 : gap(b, x, y) < .8;
        if (!take && b.name === "torso" && o === 0) take = y > throat && !gadget(x, y) && (!puffs || Math.abs(x - headX) < body.r[0] * k * .8);
        if (!take && (chain(list[o], b))) take = Math.hypot(x - b.joint[0], y - b.joint[1]) < cap || kids.some(([c, r]) => Math.hypot(x - c.joint[0], y - c.joint[1]) < r);
        if (!take && b.name === "head" && list[o].name === "torso") take = Math.hypot(x - b.joint[0], y - b.joint[1]) < b.r * .42;
        if (!take && b.name.startsWith("upper_arm") && list[o].name === "torso") take = Math.hypot(x - b.joint[0], y - b.joint[1]) < b.r * .95;
        if (take) { m[i] = 1; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
      }
      return tidy({ m, box });
    });

    let hairRows = [], hairStrand = () => 0;
    // --- The back page: along the edge the picture goes on, the middle takes the colour of its row.
    const back = below.slice(), turn = face.turn < 0 ? -1 : 1;
    for (const b of list) {
      if (b.arm || b.leg) continue;
      const head = b.name === "head", src = head ? front : below, d = depthOf(masks[b.id].m), rows = [], ends = [];
      const skin = [0, 0, 0]; if (head && kind.startsWith("human")) { const [nx, ny] = [body.nose[0] / 100 * PAGE_W, body.nose[1] / 100 * PAGE_H]; let n = 0; for (let v = -4; v <= 4; v++) for (let u = -6; u <= 4; u++) { const j = ((ny + v | 0) * PAGE_W + (nx + u | 0)) * 3; n++; for (let c = 0; c < 3; c++) skin[c] += src[j + c]; } for (let c = 0; c < 3; c++) skin[c] /= n; }
      // Skin of any brightness: the same mixture of red, green and blue as the nose.
      const isSkin = (j, near3 = .09) => { if (!skin[0]) return false; const a = src[j] + src[j + 1] + src[j + 2] || 1, b2 = skin[0] + skin[1] + skin[2]; return Math.abs(src[j] / a - skin[0] / b2) + Math.abs(src[j + 1] / a - skin[1] / b2) + Math.abs(src[j + 2] / a - skin[2] / b2) < near3; };
      const deepest = d.reduce((a, v) => Math.max(a, v), 0), rim = head ? 5 : Math.max(4.5, deepest * .24); // an open jacket shows the shirt in the middle: the back is what comes round the side
      for (let y = 0; y < PAGE_H; y++) {
        const list3 = []; let l = 0, q2 = PAGE_W - 1; if (head) { while (l < q2 && !d[cell(l, y)]) l++; while (q2 > l && !d[cell(q2, y)]) q2--; } ends.push([l, q2]);
        for (let x = 0; x < PAGE_W; x++) { const e = d[cell(x, y)]; if (e > 1.5 && e < rim && (!head || (turn > 0 ? x - l : q2 - x) < (q2 - l) * .3)) { const j = (y * PAGE_W + x) * 3; if (isSkin(j, y > face.eyes / 100 * PAGE_H ? .15 : .09)) continue; list3.push([src[j], src[j + 1], src[j + 2], src[j] * .3 + src[j + 1] * .6 + src[j + 2] * .1]); } }
        list3.sort((a, c) => a[3] - c[3]); const cut = list3.slice(list3.length * .25 | 0, Math.ceil(list3.length * .75));
        rows.push(cut.length ? [0, 1, 2].map((c) => cut.reduce((s, q) => s + q[c], 0) / cut.length) : null);
      }
      // An ear or a jewel is a short band of rows: on the head the middle value of a tall window passes it over.
      // Dark hair over a dark skin: below the eyes only what looks like the hair of the crown counts.
      if (skin[0]) {
        const locks = []; for (let y = 2; y < (face.eyes - 1) / 100 * PAGE_H; y += 2) for (let x = ends[y][0] + 3; x < ends[y][1] - 3; x += 2) { const e = (y * PAGE_W + x) * 3; if (!isSkin(e, .15)) locks.push([src[e] + src[e + 1] + src[e + 2], src[e], src[e + 1], src[e + 2]]); }
        locks.sort((p, q) => p[0] - q[0]); const some = locks.slice(locks.length * .25 | 0, Math.max(1, locks.length * .55 | 0)), tone = [1, 2, 3].map((c) => some.reduce((t, q) => t + q[c], 0) / Math.max(1, some.length));
        if (locks.length > 40 && tone[0] + tone[1] + tone[2] < 260) rows.forEach((q, y) => { if (q) rows[y] = tone.slice(); });
      }
      const tallness = rows.filter(Boolean).length, reach = head ? Math.round(tallness * .24) : 15, middle = (y) => { const near = []; for (let e = skin[0] ? reach >> 1 : reach; near.length < 6 && e < PAGE_H; e += 6) { near.length = 0; for (let j = Math.max(0, y - e); j <= Math.min(PAGE_H - 1, y + e); j += 2) if (rows[j]) near.push(rows[j]); } near.sort((a, c) => a[0] * .3 + a[1] * .6 + a[2] * .1 - c[0] * .3 - c[1] * .6 - c[2] * .1); const q = near.slice(near.length * .35 | 0, Math.ceil(near.length * .65)); return q.length ? [0, 1, 2].map((c) => q.reduce((s, v) => s + v[c], 0) / q.length) : null; };
      const soft = head ? rows.map((v, y) => ends[y][1] > ends[y][0] ? middle(y) : null) : rows.map((v, y) => v && middle(y)).map((_, y, calm) => { const s = [0, 0, 0]; let n = 0; for (let j = Math.max(0, y - 3); j <= Math.min(PAGE_H - 1, y + 3); j++) if (calm[j]) { n++; calm[j].forEach((v, c) => { s[c] += v; }); } return n ? s.map((v) => v / n) : null; });
      // The back of the head: strands of hair, tufts of fur or a smooth shell, as lively as the picture is on the crown.
      const dice = (a, b2) => { let h2 = Math.imul(a, 374761393) + Math.imul(b2, 668265263) | 0; h2 = Math.imul(h2 ^ h2 >>> 13, 1274126177); return ((h2 ^ h2 >>> 16) >>> 0) / 4294967296 - .5; };
      const noise = (x, y) => { const a = Math.floor(x), c = Math.floor(y), u = x - a, v = y - c, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v); return (dice(a, c) * (1 - p) + dice(a + 1, c) * p) * (1 - q) + (dice(a, c + 1) * (1 - p) + dice(a + 1, c + 1) * p) * q; };
      const coat = /^human/.test(kind) ? [.62, .055, 1] : /^(high|profound)/.test(kind) ? [.42, .13, 1] : [.09, .05, .35]; let lively = 0;
      if (head) { let n = 0; for (let y = 2; y < PAGE_H * body.head[1] / 100; y += 2) for (let x = ends[y][0] + 4; x < ends[y][1] - 4; x += 2) { const e = (y * PAGE_W + x) * 3; if (isSkin(e)) continue; lively += Math.abs(src[e + 1] - (src[e - 8] + src[e + 10]) / 2); n++; } lively = Math.max(5, Math.min(20, n ? lively / n * 1.3 : 8)) * coat[2]; }
      const strand = (x, y) => { const bow = (x - PAGE_W * body.head[0] / 100) * .012 * (y - PAGE_H * body.head[1] / 100) * .1, a = x + bow; return (noise(a * coat[0], y * coat[1]) + .6 * noise(a * coat[0] * .37 + 90, y * coat[1] * .6)) * 2.6 * lively; };
      if (head) { const last = Math.round(face.mouth / 100 * PAGE_H), calm = soft.map((_, y) => { const t = [0, 0, 0]; let n = 0; for (let j = Math.max(0, Math.min(y, last) - 14); j <= Math.min(last, y + 14); j++) if (soft[j]) { n++; soft[j].forEach((v, c) => { t[c] += v; }); } return n ? t.map((v) => v / n) : null; }); hairRows = calm; hairStrand = strand; for (let y = 0; y < PAGE_H; y++) if (soft[y] && calm[y]) soft[y] = calm[y]; }
      for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) {
        const c = cell(x, y); if (!masks[b.id].m[c] || (!head && owner[c] >= 0 && list[owner[c]].name === "head" && y * H / PAGE_H < throat) || !soft[y]) continue;
        if (head && ((!/^(high|profound)/.test(kind) && y > (face.chin - .3) / 100 * PAGE_H) || (/^(human|sogmian)/.test(kind) && Math.abs(x * W / PAGE_W - at(body.head)[0]) > body.r[0] * k * 1.2))) { const g = (y * PAGE_W + x) * 3; for (let n = 0; n < 3; n++) back[g + n] = src[g + n]; continue; }
        if (head) { const g = (y * PAGE_W + x) * 3, o = strand(x, y) - (/^ustur/.test(kind) ? [.42, .7].reduce((t, q) => t + Math.max(0, 1.6 - Math.abs(y / PAGE_H * 100 - (body.head[1] * 2 - body.chin) - (body.chin * 2 - body.head[1] * 2) * q) * PAGE_H / 100) * 26, 0) : 0), tone = Math.max(.35, (soft[y][0] + soft[y][1] + soft[y][2]) / 480); for (let n = 0; n < 3; n++) back[g + n] = Math.max(0, Math.min(255, soft[y][n] * (1 - .1 * Math.min(1, Math.max(0, 3 - d[c]) / 3)) + o * tone)); continue; }
        const j = (y * PAGE_W + x) * 3, from = head ? (y * PAGE_W + (turn > 0 ? ends[y][0] + Math.min(x - ends[y][0], ends[y][1] - x) : ends[y][1] - Math.min(x - ends[y][0], ends[y][1] - x))) * 3 : j, t = Math.max(0, Math.min(1, (d[c] - (head ? 1 : 1.5)) / 5)), e = t * t * (3 - 2 * t);
        // The weave and the fur: small differences of the picture stay, large shapes do not.
        const q = Math.min(PAGE_W - 1, x + 3), l = (Math.max(0, y - 3) * PAGE_W + Math.max(0, x - 3)) * 3, g = (Math.min(PAGE_H - 1, y + 3) * PAGE_W + q) * 3;
        for (let n = 0; n < 3; n++) { const grain = Math.max(head ? -16 : -6, Math.min(head ? 16 : 6, src[j + n] - (src[l + n] + src[g + n]) / 2)); back[j + n] = src[from + n] * (1 - e) + (soft[y][n] + grain * (head ? .3 : .7)) * e; }
      }
    }
    // Where a point of the card lies on the back: [0…1 from the spine to the shoulder, 0…1 from the neck to the waist].
    const drawn = BACKS[suit] || TAILORED, rows0 = { top: (body.chin + 2.2) / 100 * H, waist: (body.R.hip[1] + body.L.hip[1]) / 200 * H - 2, a: (body.R.sh[0] + body.L.sh[0]) / 200 * W, b: (body.R.hip[0] + body.L.hip[0]) / 200 * W, half: (body.L.sh[0] - body.R.sh[0]) / 200 * W * .74 };
    const chart = (x, y) => { const v = (y - rows0.top) / (rows0.waist - rows0.top); return [Math.abs(x - rows0.a - (rows0.b - rows0.a) * Math.max(0, Math.min(1, v))) / rows0.half, v]; }, ratio = (rows0.waist - rows0.top) / rows0.half;
    const lineGap = (p, u, v) => { let g = 9; for (let i = 0; i < p.length - 1; i++) g = Math.min(g, near(u, v * ratio, [p[i][0], p[i][1] * ratio], [p[i + 1][0], p[i + 1][1] * ratio])); return g; };
    // How deep inside a filled shape: 0 on its edge.
    const within = (edge, u, v) => { const last = edge[edge.length - 1]; if (v < edge[0][1] || v > last[1]) return -1; let i = 0; while (i < edge.length - 2 && v > edge[i + 1][1]) i++; const a = edge[i], b = edge[i + 1], w2 = a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1] || 1); return Math.min(w2 - u, edge[0][0] > .2 && edge[0][1] >= 0 ? (v - edge[0][1]) * ratio + .02 : 9, last[0] > .2 ? (last[1] - v) * ratio + .02 : 9); };
    const seams = drawn.lines.filter((l) => l[0] === "seam").map((l) => l.slice(2));
    const rise = (x, y) => { const [u, v] = chart(x, y); let t = 0; for (const q of drawn.fills || []) if (q.rise) { const e = within(q.edge, u, v); if (e > 0) t += q.rise * Math.min(1, e / .16) ** .6; } if (drawn.tiles && v < .5) t += drawn.tiles * Math.min(1, Math.min(...seams.map((p) => lineGap(p, u, v))) / .14) ** .7; return t * k; };
    {
      const torso = masks[1].m, half = rows0.half * PAGE_W / W;
      const vivid = [], shell = [], sleeve = [], cloth = [], collar = []; for (let y = 0; y < PAGE_H; y += 2) for (let x = 0; x < PAGE_W; x += 2) { const o = owner[cell(x, y)], j = (y * PAGE_W + x) * 3; if (o < 0) continue; const c = [front[j], front[j + 1], front[j + 2]], hi = Math.max(...c), lo = Math.min(...c), sum = c[0] + c[1] + c[2]; if (o === 1 || list[o].leg) vivid.push([(hi - lo) * hi, c]); if (list[o].arm) shell.push([sum, c]); if (list[o].name === (body.look ? "upper_arm_L" : "upper_arm_R") && y / PAGE_H * 100 < body.R.sh[1] + body.r[2] * 1.6) sleeve.push([sum, c]); if (o === 1) { cloth.push([sum, c]); if (y / PAGE_H * 100 < body.chin + 6) collar.push([sum, c]); } }
      const best = (l, a, b) => { l.sort((p, q) => q[0] - p[0]); const q = l.slice(l.length * a | 0, Math.max((l.length * a | 0) + 1, l.length * b | 0)); return q.length ? [0, 1, 2].map((n) => q.reduce((t, v) => t + v[1][n], 0) / q.length) : [90, 90, 95]; };
      const ink = { glow: best(vivid, 0, .02), plate: best(shell, .05, .4), sleeve: best(sleeve, .3, .7), pack: best(cloth, .7, .95).map((v) => v * .8 + 14), collar: best(collar, .15, .6).map((v) => Math.min(225, v * 1.05)), dark: best(cloth, .85, 1).map((v) => v * .5), seam: [24, 24, 27] };
      const plain = back.slice();
      for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) {
        const c = cell(x, y); if (!torso[c] || (owner[c] === 0 && y * H / PAGE_H < throat)) continue;
        const [u, v] = chart(x * W / PAGE_W, y * H / PAGE_H), j = (y * PAGE_W + x) * 3; if (v < -.12 || v > 1.2) continue;
        const own = [plain[j], plain[j + 1], plain[j + 2]], colour = (name) => name === "cloth" ? own.map((q) => Math.min(235, q * 1.12 + 16)) : name === "cord" ? own.map((q) => Math.min(150, q * 1.1 + 46)) : name === "fold" ? own.map((q) => q * .5) : name === "pale" ? own.map((q, n) => q * .4 + [205, 192, 172][n] * .6) : ink[name];
        // The hollow of the spine and the shoulder blades, as light would draw them.
        const blade = Math.max(0, 1 - Math.hypot((u - .48) / .36, (v - .3) / .24)), spine = Math.max(0, 1 - u / .13) * Math.max(0, Math.min(1, v * 5)) * Math.max(0, Math.min(1, (1.05 - v) * 5)), form = 1 + .16 * blade - .16 * spine;
        for (let n = 0; n < 3; n++) back[j + n] *= form;
        for (const q of drawn.fills || []) { const e = within(q.edge, u, v), a = Math.max(0, Math.min(1, e * half + .5)); if (!a) continue; const to = colour(q.ink), rim = q.rise ? .72 + .28 * Math.min(1, e / .12) : 1; for (let n = 0; n < 3; n++) { const grain = Math.max(-6, Math.min(6, plain[j + n] - (plain[Math.max(0, j - 9) + n] + plain[Math.min(plain.length - 3, j + 9) + n]) / 2)); back[j + n] += ((to[n] + grain) * rim * (q.ink === "plate" ? 1.08 - .4 * Math.max(0, v) : form) - back[j + n]) * a; } }
        if (drawn.tiles && v < .5) { const g = Math.min(...seams.map((p) => lineGap(p, u, v))), e = .66 + .5 * Math.min(1, g / .16) ** .6; for (let n = 0; n < 3; n++) back[j + n] *= e; }
        for (const [name, wide, ...p] of drawn.lines) { const a = Math.max(0, Math.min(1, (wide - lineGap(p, u, v)) * half + .5)) * (name === "cord" ? .8 : name === "fold" ? .6 : 1); if (a) { const to = colour(name); for (let n = 0; n < 3; n++) back[j + n] += (to[n] - back[j + n]) * a; } }
      }
    }
    // The head once more, as sharp as the picture allows.
    const hm = masks[0].box, pad = 3, hx = (hm[0] + hm[2]) / 2, hy = (hm[1] + hm[3]) / 2, hh = Math.max((hm[3] - hm[1]) / 2 + pad, ((hm[2] - hm[0]) / 2 + pad) * H / W * 1), hw = hh * W / H;
    const close = [(hx - hw) / W, (hy - hh) / H, (hx + hw + 1) / W, (hy + hh + 1) / H], big = shrink(px, w, h, [close[0] * w, close[1] * h, close[2] * w, close[3] * h], PAGE_W, PAGE_H), gw = big.alpha.map((a) => a > .97 ? 1 : 0);
    fill(big.rgb, gw, PAGE_W, PAGE_H);
    const atlas = { width: PAGE_W * 2, height: PAGE_H * 2, data: new Uint8ClampedArray(PAGE_W * PAGE_H * 16) };
    [front, below, back, big.rgb].forEach((p, n) => { for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) { const j = (y * PAGE_W + x) * 3, o = ((y + (n >> 1) * PAGE_H) * PAGE_W * 2 + x + (n & 1) * PAGE_W) * 4; atlas.data[o] = p[j]; atlas.data[o + 1] = p[j + 1]; atlas.data[o + 2] = p[j + 2]; atlas.data[o + 3] = 255; } });
    const uvAt = (n, x, y) => { let u = x / W, v = y / H; if (n === 3) { u = (u - close[0]) / (close[2] - close[0]); v = (v - close[1]) / (close[3] - close[1]); } const e = .002; return [((n & 1) + Math.max(e, Math.min(1 - e, u))) / 2, 1 - ((n >> 1) + Math.max(e, Math.min(1 - e, v))) / 2]; };

    // --- Metres. Both soles on the floor: the camera looked down a little and the far foot stands higher on the card.
    let top = H; for (let i = 0; i < W * H; i++) if (owner[i] >= 0) { top = i / W | 0; break; }
    const sole = {}; for (const S of ["R", "L"]) sole[S] = masks[list.find((b) => b.name === "foot_" + S).id].box[3] + 1;
    const ground = Math.max(sole.R, sole.L), unit = tall / (ground - top), cx = list[1].joint[0];
    const place = (b, x, y, z) => { const hip = b.leg ? body[b.side].hip[1] / 100 * H : 0; return [(x - cx) * unit, (ground - (b.leg && y > hip ? hip + (y - hip) * (ground - hip) / (sole[b.side] - hip) : y)) * unit, z * unit]; };
    // Forearms hang a little ahead of the hips.
    const ahead = (b, y) => { if (!b.arm) return 0; const q = body[b.side], e = q.el[1] / 100 * H, t = q.tip[1] / 100 * H; return Math.max(0, Math.min(1, (y - e) / (t - e))) * 3.6 * k; };
    // The head has a net of its own, several times finer: most of the polygons go to the face (owner 26.12.2026).
    const zoom = 1 / (close[3] - close[1]), hx0 = close[0] * W, hy0 = close[1] * H, headMask = { m: new Uint8Array(W * H), box: [W, H, 0, 0] }, coarse = masks[0].m;
    const tight = shrink(px, w, h, [close[0] * w, close[1] * h, close[2] * w, close[3] * h], W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const gx = hx0 + (x + .5) / zoom - .5, gy = hy0 + (y + .5) / zoom - .5, i0 = Math.round(gy) * W + Math.round(gx);
      if (gx < 1 || gy < 1 || gx > W - 2 || gy > H - 2) continue;
      // Its own outline comes from the sharp picture; the cut through the neck from the coarse one, smoothed.
      const x0 = gx | 0, y0 = gy | 0, u = gx - x0, v = gy - y0, c = y0 * W + x0, soft = (coarse[c] * (1 - u) + coarse[c + 1] * u) * (1 - v) + (coarse[c + W] * (1 - u) + coarse[c + W + 1] * u) * v;
      const free = !(owner[i0] >= 0 && owner[i0] !== 0), beside = coarse[c] || coarse[c + 1] || coarse[c + W] || coarse[c + W + 1];
      if (tight.alpha[y * W + x] > .5 && (soft > .5 || (free && beside))) { headMask.m[y * W + x] = 1; const q = headMask.box; q[0] = Math.min(q[0], x); q[1] = Math.min(q[1], y); q[2] = Math.max(q[2], x); q[3] = Math.max(q[3], y); }
    }
    tidy(headMask);
    // Light and dark of the face, without the large shapes: a brow and a cheek stand out, an eye socket goes in.
    const light = new Float32Array(W * H * 3); for (let i = 0; i < W * H; i++) light[i * 3] = tight.rgb[i * 3] * .3 + tight.rgb[i * 3 + 1] * .6 + tight.rgb[i * 3 + 2] * .1;
    const blur = (r) => { let f = Float32Array.from({ length: W * H }, (_, i) => light[i * 3]); for (let pass = 0; pass < 2; pass++) for (const [dx, n, step] of [[1, W, 1], [W, H, 1]]) { const o = new Float32Array(W * H); for (let i = 0; i < W * H; i++) { const p = dx === 1 ? i % W : i / W | 0; let t = 0, k2 = 0; for (let j = -r; j <= r; j += step) if (p + j >= 0 && p + j < n) { t += f[i + j * dx]; k2++; } o[i] = t / k2; } f = o; } return f; };
    const fine = blur(2), broad = blur(9), relief = fine.map((v, i) => headMask.m[i] ? Math.max(-1, Math.min(1, (v - broad[i]) / 60)) : 0);

    const form = FORM[kind.split(" ")[0]], bulk = form.scale * (kind === "ustur 2" ? 1.42 : 1), tallCells = ground - top;
    // --- The skull: rows from the crown to the chin, every row an egg turned by the angle of the face.
    const skull = (() => {
      const m = masks[0].m, d = depthOf(m), Y0 = face.crown * k, Y1 = face.chin * k, mid = (Y0 + Y1) / 2;
      let half0 = 0; { const list2 = []; for (let y = Math.round(Y0 + (Y1 - Y0) * .25); y < Y0 + (Y1 - Y0) * .7; y++) { let n = 0, best = 0; for (let x = 0; x < W; x++) if (m[y * W + x]) { n++; best = Math.max(best, n); } else n = 0; list2.push(best / 2); } list2.sort((p, q) => p - q); half0 = Math.min(list2[list2.length >> 1], body.r[0] * k * 1.35); }
      // Ears, spikes, buns and gadgets are thinner than the head: worn away and grown back, they are gone.
      const furry = /^(high|profound)/.test(kind), wear = half0 * (furry ? .6 : .42), core = new Uint8Array(W * H); for (let i = 0; i < core.length; i++) core[i] = d[i] > wear ? 0 : 1; const grown = depthOf(core), open = new Uint8Array(W * H); for (let i = 0; i < open.length; i++) open[i] = m[i] && grown[i] <= wear + .5 ? 1 : 0;
      const a0 = face.turn * Math.PI / 180, sin = Math.sin(a0), cos = Math.cos(a0), form0 = FORM[kind.split(" ")[0]], N = 64, rows2 = [];
      const skinAt = (i) => { const a = rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2] || 1, n = (Math.round(body.nose ? body.nose[1] * k : Y1) * W + Math.round((body.nose || body.head)[0] / 100 * W)) * 3, t = rgb[n] + rgb[n + 1] + rgb[n + 2] || 1; return Math.abs(rgb[i * 3] / a - rgb[n] / t) + Math.abs(rgb[i * 3 + 1] / a - rgb[n + 1] / t) + Math.abs(rgb[i * 3 + 2] / a - rgb[n + 2] / t) < .09; };
      let topRow = Y0; for (let y = Math.round(Y0 - 4 * k); y < mid; y++) { let n = 0; for (let x = 0; x < W; x++) n += open[y * W + x]; if (n > half0 * .5) { topRow = y; break; } }
      for (let j = 0; j <= N; j++) {
        const t = j / N, y = topRow + (Y1 - topRow) * t, u = t, yi = Math.max(0, Math.min(H - 1, Math.round(y))); let l = W, q = -1, hair = 0, all = 0;
        for (let x = 0; x < W; x++) if (open[yi * W + x]) { l = Math.min(l, x); q = Math.max(q, x + 1); }
        const front2 = along(SKULL, u, 1) * form0.head[0] * half0, back2 = along(SKULL, u, 2) * form0.head[1] * half0;
        if (q < l) { rows2.push(null); continue; }
        // A cape or a collar beside the cheeks does not widen the head.
        if (y > (face.eyes + .8) * k && (q - l) / 2 > half0 * 1.1) { const mid3 = (l + q) / 2, was = rows2.slice().reverse().find(Boolean), c3 = was ? was.mid : mid3; l = Math.max(l, c3 - half0 * 1.1); q = Math.min(q, c3 + half0 * 1.1); }
        // Half width and axis so that the turned egg fills the outline exactly.
        const fit = (hw) => { let lo = hw * .2, hi = hw * 1.3; const reach = (A) => Math.sqrt(A * A * cos * cos + front2 * front2 * sin * sin) + Math.sqrt(A * A * cos * cos + back2 * back2 * sin * sin); for (let n = 0; n < 18; n++) { const A = (lo + hi) / 2; if (reach(A) > hw * 2) hi = A; else lo = A; } return (lo + hi) / 2; };
        const A = fit((q - l) / 2), right = Math.sqrt(A * A * cos * cos + (sin > 0 ? front2 : back2) ** 2 * sin * sin);
        for (let x = l; x < q; x++) if (m[yi * W + x]) { all++; if (!skinAt(yi * W + x)) hair++; }
        rows2.push({ y, A, mid: (l + q) / 2, x: q - right, front: front2, back: back2, hair: all ? hair / all : 0 });
      }
      for (let j = 0; j <= N; j++) if (!rows2[j]) rows2[j] = { ...(rows2.slice(j).find(Boolean) || rows2.slice(0, j).reverse().find(Boolean) || { A: half0, x: body.head[0] / 100 * W, front: half0, back: half0, hair: 0 }), y: topRow + (Y1 - topRow) * j / N };
      { const mid2 = rows2.slice(N * .2 | 0, N * .75 | 0).map((q) => q.x).sort((p, q) => p - q), line = mid2[mid2.length >> 1]; for (const q of rows2) { const off = q.x - line, most = half0 * .1; if (Math.abs(off) > most) { const cutoff = Math.abs(off) - most; q.x = line + Math.sign(off) * most; q.A = Math.max(q.A * .6, q.A - cutoff); } } }
      const jawFrom = rows2.findIndex((q) => q.y >= (face.nose + .2) * k), base = rows2[Math.max(0, jawFrom - 4)], human = kind.startsWith("human");
      // Below the nose the outline is hair, neck and collar: there the jaw is the race's own. Long hair keeps the back wide.
      const long = human && rows2.slice(jawFrom).reduce((t, q) => t + q.hair, 0) / (N + 1 - jawFrom) > .3;
      rows2.forEach((q, j) => { q.wide = q.A; if (j > jawFrom) { const t = (j - jawFrom) / (N - jawFrom), e = t ** 1.7; q.A = base.A * (1 + (traits.jaw[0] - 1) * e); q.x = base.x; q.front = base.front * (1 + (traits.jaw[1] - 1) * e); q.back = base.back * (long ? 1 - .22 * e : 1 + (traits.jaw[2] - 1) * e); q.wide = long ? Math.max(q.A, Math.min(base.A * 1.06, base.A)) : q.A; } });
      for (let pass = 0; pass < 3; pass++) { const old = rows2.map((q) => ({ ...q })); for (let j = 1; j < N; j++) for (const n of ["A", "x", "front", "back", "wide"]) rows2[j][n] = (old[j - 1][n] + old[j][n] * 2 + old[j + 1][n]) / 4; }
      // The crown and the underside of the chin close in a dome.
      for (let j = 0; j <= N; j++) { const t = j / N, e = Math.min(1, Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t / .1)) ** 2)) + (j ? .04 : 0)), g = 1 - Math.max(0, (t - .9) / .1) ** 2.2 * .7; for (const n of ["A", "front", "back", "wide"]) rows2[j][n] *= e * g; }
      const spots = traits.list.map(([at2, side, wide, tallness, far]) => [(typeof at2 === "string" ? face[at2] : face[at2[0]] + at2[1]) * k, side, wide, tallness * k, far * half0]);
      /** A point of the skin: angle from the nose, row 0…1. Cells of the card: x, y and z to the viewer. */
      const point = (b, t) => {
        const p = Math.max(0, Math.min(N, t * N)), j = Math.min(N - 1, p | 0), e = p - j, R = rows2[j], Q = rows2[j + 1], v = (n) => R[n] + (Q[n] - R[n]) * e, c = Math.cos(b), y = v("y"), A = c > 0 ? v("A") : v("A") + (v("wide") - v("A")) * Math.min(1, -c * 2.5);
        const s2 = A * Math.sin(b); let z = (c > 0 ? v("front") : v("back")) * c;
        if (c > 0) { const side = Math.abs(s2) / half0; let out = 0; for (const [sy, sx, wx, wy, far] of spots) { const a = (side - sx) / wx, q = (y - sy) / wy; if (a * a + q * q < 7) out += far * Math.exp(-a * a - q * q); if (sx && side + sx < wx * 2.6) out += far * Math.exp(-(((side + sx) / wx) ** 2) - q * q) * (sx > .2 ? 0 : 1); } z += out * Math.min(1, c * 2.2); }
        return [v("x") + s2 * cos + z * sin, y, z * cos - s2 * sin, s2, z];
      };
      const inside = (x, y, spare = 0) => { const p = (y - topRow) / (Y1 - topRow) * N; if (p < 0 || p > N) return false; const q = rows2[Math.round(p)], g = (a) => Math.sqrt(q.A * q.A * cos * cos + a * a * sin * sin); return x > q.x - g(sin > 0 ? q.back : q.front) + spare && x < q.x + g(sin > 0 ? q.front : q.back) - spare; };
      return { point, inside, half: half0, sin, cos, top: topRow, bottom: Y1, axis: base.x, long };
    })();
    // --- Its skin, unrolled: the angle runs down the page, the height across. Every spot takes the picture where it is seen,
    // else its twin on the other side of the face, else hair, fur or shell.
    const ROUND = lite ? 44 : 92, TALL = lite ? 28 : 58, open01 = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const angleOf = (t) => { const q = t * 2 - 1, a = Math.abs(q); return Math.sign(q) * (a * .56 + a * a * a * .44) * Math.PI; };
    const net = []; for (let i = 0; i <= ROUND; i++) for (let j = 0; j <= TALL; j++) net.push(skull.point(angleOf(i / ROUND), j / TALL));
    const facing = net.map((p, n) => { const i = n / (TALL + 1) | 0, j = n % (TALL + 1), a = net[Math.min(ROUND, i + 1) * (TALL + 1) + j], c = net[Math.max(0, i - 1) * (TALL + 1) + j], u = net[i * (TALL + 1) + Math.min(TALL, j + 1)], v = net[i * (TALL + 1) + Math.max(0, j - 1)], ax = a[0] - c[0], ay = a[1] - c[1], az = a[2] - c[2], bx = u[0] - v[0], by = u[1] - v[1], bz = u[2] - v[2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; return nz / (Math.hypot(nx, ny, nz) || 1); });
    const onNet = (list2, i, j, n) => { const a = Math.min(ROUND - 1, i | 0), b = Math.min(TALL - 1, j | 0), u = i - a, v = j - b, g = (p, q) => n === undefined ? list2[p * (TALL + 1) + q] : list2[p * (TALL + 1) + q][n]; return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v; };
    // Hair and collars hang in front of the far cheek of a human: that cheek is the near one again; the eye stays its own.
    const human2 = kind.startsWith("human");
    const baked = new Float32Array(PAGE_W * PAGE_H * 3);
    const seen = (i, j) => {
      const x = onNet(net, i, j, 0), y = onNet(net, i, j, 1), look = open01(.1, .5, onNet(facing, i, j)), mine = (() => { const X = Math.max(0, Math.min(W - 2, x)), Y = Math.max(0, Math.min(H - 2, y)), a0 = X | 0, b0 = Y | 0, p = X - a0, q = Y - b0, g = (e) => owner[e] === 0 ? 1 : owner[e] < 0 ? .25 : .03, c = b0 * W + a0; return (g(c) * (1 - p) + g(c + 1) * p) * (1 - q) + (g(c + W) * (1 - p) + g(c + W + 1) * p) * q; })();
      const u = (x / W - close[0]) / (close[2] - close[0]) * PAGE_W - .5, v = (y / H - close[1]) / (close[3] - close[1]) * PAGE_H - .5, x0 = Math.max(0, Math.min(PAGE_W - 2, Math.floor(u))), y0 = Math.max(0, Math.min(PAGE_H - 2, Math.floor(v))), e = Math.max(0, Math.min(1, u - x0)), g = Math.max(0, Math.min(1, v - y0)), n = (y0 * PAGE_W + x0) * 3, m = n + PAGE_W * 3;
      const turnedTo = angleOf(i / ROUND) * Math.sign(skull.sin); const from2 = .28 + .32 * (1 - open01(face.eyes * k + .5 * k, face.eyes * k + 1.9 * k, y)), clear = human2 ? 1 - open01(from2, from2 + .2, turnedTo) * .985 : 1;
      return [look * mine * clear, ...[0, 1, 2].map((q) => (big.rgb[n + q] * (1 - e) + big.rgb[n + 3 + q] * e) * (1 - g) + (big.rgb[m + q] * (1 - e) + big.rgb[m + 3 + q] * e) * g)];
    };
    for (let v = 0; v < PAGE_H; v++) for (let u = 0; u < PAGE_W; u++) {
      const i = v / (PAGE_H - 1) * ROUND, j = u / (PAGE_W - 1) * TALL, a = seen(i, j), b = a[0] > .98 ? [0, 0, 0, 0] : seen(ROUND - i, j), w1 = a[0], w2 = b[0] * (1 - w1) ** 1.4, sum = w1 + w2, t = open01(0, .55, sum), y = onNet(net, i, j, 1) * PAGE_H / H, tone = hairRows[Math.max(0, Math.min(PAGE_H - 1, Math.round(y)))] || [90, 90, 95], o = t < 1 ? hairStrand(angleOf(v / (PAGE_H - 1)) * 62 + PAGE_W, y) * Math.max(.35, (tone[0] + tone[1] + tone[2]) / 480) : 0, n = (v * PAGE_W + u) * 3;
      for (let q = 0; q < 3; q++) { const skin2 = sum > 1e-4 ? (a[q + 1] * w1 + b[q + 1] * w2) / sum : 0; baked[n + q] = skin2 * t + Math.max(0, Math.min(255, tone[q] + o)) * (1 - t); }
    }
    for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) { const j = (y * PAGE_W + x) * 3, o = ((y + PAGE_H) * PAGE_W * 2 + x + PAGE_W) * 4; atlas.data[o] = baked[j]; atlas.data[o + 1] = baked[j + 1]; atlas.data[o + 2] = baked[j + 2]; }

    // Beside the skull stay the ears, crests, buns and locks, each as thick as it is wide, and the neck under the jaw.
    const furry2 = /^(high|profound)/.test(kind), twins = furry2 || kind.startsWith("mierese"), earLine = furry2 ? H : skull.bottom - skull.half * .9;
    const aside = (X) => wears && !tufted && Math.abs(X - headX) > body.r[0] * k * 1.2;
    { const m = headMask.m, neckTop = [skull.axis - skull.sin * skull.half * .25, skull.bottom - skull.half * .75], neckEnd = [list[0].joint[0], list[0].joint[1] + 1.5 * k], wide = traits.neck * skull.half;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = hx0 + x / zoom, Y = hy0 + y / zoom, i = y * W + x, keep = m[i] && !skull.inside(X, Y, .9) && (Y < (kind.startsWith("ustur") ? face.nose * k : throat) || gadget(X, Y) || (puffs && Math.abs(X - headX) >= body.r[0] * k * .8 && Y < (body.chin + 2.4) * k)); m[i] = keep ? 1 : 0; }
      if (twins) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = hx0 + x / zoom, Y = hy0 + y / zoom, far = (X - skull.axis) * Math.sign(skull.sin) > -skull.half * .12; if (Y > earLine - 1 && Y < earLine + 1.5) m[y * W + x] = 0; else if (Y <= earLine && (far || (furry2 && Y > face.eyes * k - 1.5 * k && Y < throat))) m[y * W + x] = 0; }
      // A sliver along the outline is not a lock: what is thinner than a finger goes.
      const deep2 = depthOf(m), seed = new Uint8Array(W * H); for (let i = 0; i < seed.length; i++) seed[i] = deep2[i] > 3.6 ? 0 : 1; const back3 = depthOf(seed); for (let i = 0; i < m.length; i++) if (m[i] && back3[i] > 4.6) m[i] = 0;
      if (/^(high|profound)/.test(kind)) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = hx0 + x / zoom, Y = hy0 + y / zoom; if (Y > earLine && !gadget(X, Y)) m[y * W + x] = 0; }
      tidy(headMask, 60, (skull.half * zoom) ** 2 * (furry2 ? .05 : .16), (x, y) => aside(hx0 + x / zoom)); }
    const beside = (X, Y) => { const side = -(X - skull.axis) / skull.cos * skull.sin - skull.half * .08, low = Math.max(0, Math.min(1, (Y - skull.bottom + skull.half * .9) / (skull.half * .6))) * (Math.abs(X - skull.axis) < skull.half * .85 ? 1 : 0); return side * (1 - low) - skull.half * (furry2 ? .04 : .2) * low; };

    /* Trunk and limbs: a barrel along the bone. Every ring runs through the outline of the picture on both sides and is as deep as
       anatomy says; its skin is unrolled into a chart of its own: the picture in front, the back behind, and between them, where
       the picture sees nothing, the cloth of the edge goes round. */
    const charts = { torso: [1, 0, 0, PAGE_W, PAGE_H], skirt: [2, 0, 344, PAGE_W, 168] }; ["thigh_R", "shin_R", "thigh_L", "shin_L", "upper_arm_R", "forearm_R", "upper_arm_L", "forearm_L"].forEach((n, q) => { charts[n] = [2, (q & 3) * 102, (q >> 2) * 172, 102, 170]; });
    const paper = [null, new Float32Array(PAGE_W * PAGE_H * 3).fill(70), new Float32Array(PAGE_W * PAGE_H * 3).fill(70)];
    const ringsOf = (b) => {
      const { m: m0 } = masks[b.id], trunk = b.name === "torso", cloth = b.name === "skirt", d0 = depthOf(m0), wear = trunk ? 3 : 1.2, core = new Uint8Array(W * H); for (let i = 0; i < core.length; i++) core[i] = d0[i] > wear ? 0 : 1;
      const grown = depthOf(core), at5 = (x, y) => { const X = Math.round(x), Y = Math.round(y), i = Y * W + X; return X >= 0 && Y >= 0 && X < W && Y < H && m0[i] && grown[i] <= wear + .6; };
      const upright = trunk || cloth, a = upright ? null : b.seg[0][0], z0 = upright ? null : b.seg[0][1], len2 = upright ? 1 : Math.hypot(z0[0] - a[0], z0[1] - a[1]), dir = upright ? [0, 1] : [(z0[0] - a[0]) / len2, (z0[1] - a[1]) / len2], n = [dir[1], -dir[0]], rings = [];
      const low = upright ? masks[b.id].box[1] : -b.r * 1.6, high = upright ? masks[b.id].box[3] + 1 : len2 + b.r * 1.6;
      for (let t = low; t <= high; t += .75) {
        let c = upright ? [rows0.a + (rows0.b - rows0.a) * Math.max(0, Math.min(1, chart(0, t)[1])), t] : [a[0] + dir[0] * t, a[1] + dir[1] * t]; if (trunk && t < rows0.top) { const e = Math.min(1, (rows0.top - t) / (3 * k)); c[0] += (headX - c[0]) * e * .5; } if (cloth) c[0] = b.seg[0][0][0] + (b.seg[0][1][0] - b.seg[0][0][0]) * Math.max(0, Math.min(1, (t - b.seg[0][0][1]) / (b.seg[0][1][1] - b.seg[0][0][1])));
        let start = null; for (let e = 0; e < (trunk ? 9 : b.r * .8) && start === null; e += .5) for (const q of [e, -e]) if (at5(c[0] + n[0] * q, c[1] + n[1] * q)) { start = q; break; }
        if (start === null) { if (rings.length > 6) break; rings.length = 0; continue; }
        const most = trunk ? W : b.r * (cloth ? 2 : 2.4); let r2 = start, l2 = start; while (r2 < most && at5(c[0] + n[0] * r2, c[1] + n[1] * r2)) r2 += .5; while (-l2 < most && at5(c[0] + n[0] * l2, c[1] + n[1] * l2)) l2 -= .5;
        const mid = (r2 + l2) / 2; rings.push({ x: c[0] + n[0] * mid, y: c[1] + n[1] * mid, h: Math.max(.6, (r2 - l2) / 2 - .25), t });
      }
      if (rings.length < 6) return null;
      for (let pass = 0; pass < (trunk ? 4 : 5); pass++) { const o = rings.map((q) => ({ ...q })); for (let i = 1; i < rings.length - 1; i++) for (const w2 of ["x", "y", "h"]) rings[i][w2] = (o[i - 1][w2] + o[i][w2] * 2 + o[i + 1][w2]) / 4; }
      if (trunk) { let m = 9e9, at8 = 0; for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; if (q.t > rows0.top + 2 * k) continue; if (q.h < m) { m = q.h; at8 = q.x; } else if (q.h > m * 1.22) { q.x = at8 + (q.x - at8) * .3; q.h = m * 1.22; } } }
      return { rings, n, len2 };
    };
    /* A skirt: one cloth round both legs. Its sides go on where the outline ends at a slanting hem, every spot of the ring hangs
       down to the hem at that place, the back falls in folds. */
    const gownOf = () => {
      const { m } = masks[gownId], top = Math.ceil(dress.top * k), rows = [], hem = new Float32Array(W); let last = top;
      for (let y = top; y < H; y++) { let l = -1, q = -1; for (let x = 0; x < W; x++) if (m[y * W + x]) { if (l < 0) l = x; q = x + 1; hem[x] = y + 1; } if (l < 0) break; rows.push({ l, r: q }); last = y; }
      if (rows.length < 12) return null;
      const seenX = []; for (let x = 0; x < W; x++) if (hem[x] > top + 6) seenX.push(x); const xl = seenX[0], xr = seenX[seenX.length - 1]; for (let x = 0; x < W; x++) if (!(hem[x] > top + 6)) { let n = 0; while (!(hem[Math.max(xl, Math.min(xr, x - n))] > top + 6) && !(hem[Math.max(xl, Math.min(xr, x + n))] > top + 6)) n++; hem[x] = Math.max(hem[Math.max(xl, Math.min(xr, x - n))], hem[Math.max(xl, Math.min(xr, x + n))]); }
      const endL = hemAt(dress.hem, xl / W * 100 + 1) * k, endR = hemAt(dress.hem, xr / W * 100 - 1) * k;
      // Where a side has reached its hem it goes on straight.
      const fix = (key, end) => { const stop = Math.max(6, Math.min(rows.length - 1, Math.round(end - top) - 4)), from = Math.max(0, stop - 14), slope = Math.max(-.35, Math.min(.35, (rows[stop][key] - rows[from][key]) / Math.max(1, stop - from))) * .5; for (let i = stop + 1; i < rows.length; i++) rows[i][key] = rows[stop][key] + slope * (i - stop); }; fix("l", endL); fix("r", endR);
      for (let pass = 0; pass < 10; pass++) { const o = rows.map((q) => ({ ...q })); for (let i = 1; i < rows.length - 1; i++) for (const c of ["l", "r"]) rows[i][c] = (o[i - 1][c] + o[i][c] * 2 + o[i + 1][c]) / 4; }
      const hem2 = Array.from(hem); for (let pass = 0; pass < 6; pass++) { const o = hem2.slice(); for (let x = 1; x < W - 1; x++) hem2[x] = (o[x - 1] + o[x] * 2 + o[x + 1]) / 4; }
      const row = (y) => { const p = Math.max(0, Math.min(rows.length - 1.001, y - top)), i = p | 0, e = p - i; return { l: rows[i].l + (rows[i + 1].l - rows[i].l) * e, r: rows[i].r + (rows[i + 1].r - rows[i].r) * e }; };
      const depth = (y) => { const v = chart(0, y)[1], g = Math.max(0, Math.min(1, (y - top) / (6 * k))), v0 = Math.min(1.02, v), slim = 1 - .1 * Math.max(0, v - 1.05); return [along(form.torso, v0, 1) * bulk * tallCells * slim + 1.1 * k * g - .3 * k, along(form.torso, v0, 2) * bulk * tallCells * slim + 1 * k * g - .3 * k]; };
      const point = (an, j) => {
        const si = Math.sin(an), co = Math.cos(an), u = Math.sign(si) * Math.abs(si) ** .94, R0 = row(last); let y = last; const mid = (q) => (q.l + q.r) / 2, half2 = (q) => (q.r - q.l) / 2 - .4;
        let bottom = last; for (let n = 0; n < 4; n++) { const q = row(bottom), x = mid(q) + u * half2(q), a = hem2[Math.max(0, Math.min(W - 1, Math.round(x)))], b2 = endL + (endR - endL) * (u + 1) / 2, e = open01(-.3, .3, co); bottom = b2 + (a - b2) * e; }
        y = top + (bottom - top) * j; const q = row(y), [df, db] = depth(y), pleat = Math.sin(an * 11) * .42 * k * Math.min(1, j * 1.6) * open01(.45, -.1, co); return [mid(q) + u * (half2(q) + pleat * Math.abs(si)), y, co > 0 ? Math.abs(co) ** .9 * df : -(Math.abs(co) ** .9) * (db + pleat)];
      };
      return { point, side: (j, sg, e) => { const y = top + ((sg < 0 ? endL : endR) - top) * j, q = row(y); return [(q.l + q.r) / 2 + sg * (q.r - q.l) / 2 * e, y - 1]; }, middle: (j) => { const p = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => point(n / 8 * Math.PI * 2, j)); return [0, 1, 2].map((c) => p.reduce((t, q) => t + q[c], 0) / 8 - (c === 1 && j ? 2 * k : 0)); } };
    };
    // For drape(): the height and the depth of the hips in the space of the part.
    const hangOf = (pos, pivot) => { const hips = list.find((q) => q.name === "thigh_R"), y = place(hips, 0, hips.joint[1], 0)[1] - pivot[1], legs = ["R", "L"].map((S) => { const q = list.find((v) => v.name === "thigh_" + S); return place(q, q.joint[0], q.joint[1], 0)[0] - pivot[0]; }); return { y, legs, tall: tall * .11 }; };
    const barrel = (b) => {
      const trunk = b.name === "torso", cloth = b.name === "skirt", upright = trunk || cloth, gown = b.id === gownId ? gownOf() : null; if (b.id === gownId && !gown) return null; const own = gown ? { rings: [{ x: 0, y: 0, h: 1, t: 0 }, { x: 0, y: 1, h: 1, t: 1 }], n: [1, 0], len2: 1 } : ringsOf(b); if (!own) return null;
      const { rings, n, len2 } = own, hidden = body.tails === "head" && b.name === "upper_arm_" + (body.look ? "L" : "R"), other = hidden ? ringsOf(list.find((q) => q.name === "upper_arm_" + (body.look ? "R" : "L"))) : null;
      if (other) for (const [i, q] of rings.entries()) q.h = other.rings[Math.round(i / (rings.length - 1) * (other.rings.length - 1))].h;
      // Where on the card a spot of this barrel finds its picture.
      const pic = (x, y, j, si) => { if (!other) return [x, y]; const q = other.rings[Math.round(Math.max(0, Math.min(1, j)) * (other.rings.length - 1))]; return [q.x - other.n[0] * si, q.y - other.n[1] * si]; };
      const from3 = rings[0].t, span3 = rings[rings.length - 1].t - from3, TALL2 = lite ? (trunk ? 20 : 8) : trunk ? 46 : cloth ? 18 : 16, ROUND2 = lite ? (trunk ? 20 : cloth ? 33 : 10) : trunk ? 44 : cloth ? 66 : 20, src2 = b.arm ? front : b.leg && bare ? bare : below;
      for (const q of rings) {
        const e = (q.t - from3) / span3, end = Math.min(1, Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, Math.min(e, 1 - e) / (trunk ? .05 : cloth ? .16 : .09))) ** 2)) + .08);
        if (upright) { const v = chart(0, q.t)[1], shape = (w2) => along(form.torso, v, w2) * bulk * tallCells; q.f = shape(1); q.b = shape(2); if (trunk && v < .06) { const e2 = Math.min(1, (.06 - v) * 6); q.f += (q.h * .72 - q.f) * e2; q.b += (q.h * .86 - q.b) * e2; } if (cloth) { const fall = Math.max(0, Math.min(1, (v - .95) * 5)), slim = 1 - .16 * Math.max(0, v - 1.1); q.f = (along(form.torso, Math.min(1.02, v), 1) * bulk * tallCells * slim - .8 * k) + 1.5 * k * fall; q.b = (along(form.torso, Math.min(1.02, v), 2) * bulk * tallCells * slim - .8 * k) + 1.3 * k * fall; } q.f *= end; q.b *= end; }
        else { const t = Math.max(0, Math.min(1, q.t / len2)), h = q.h * form.limb, s2 = b.name.startsWith("thigh") ? [.14 - .14 * t, .34 * (1 - t) ** 1.5] : b.name.startsWith("shin") ? [-.12 * Math.sin(Math.PI * t), .34 * Math.sin(Math.PI * Math.min(1, t * 1.35)) ** 2 * (t < .74 ? 1 : 0)] : [0, 0]; q.f = h * (1 + s2[0]); q.b = h * (1 + s2[1]); }
      }
      if (b.name.startsWith("forearm")) { const at7 = rings.filter((q) => q.t > len2 * .7 && q.t < len2 * .86), most = at7.length ? at7.reduce((t, q) => t + q.h, 0) / at7.length : 9e9; for (const q of rings) if (q.t > len2 * .86) { const e = Math.min(1, (q.t - len2 * .86) / (len2 * .2)), h = most * (1 - .12 * e); if (q.h > h) { q.f *= h / q.h; q.b *= h / q.h; q.h = h; } } }
      const at6 = (j) => { const p = Math.max(0, Math.min(rings.length - 1.001, j * (rings.length - 1))), i = p | 0, e = p - i, A = rings[i], B = rings[i + 1], g = {}; for (const w2 of ["x", "y", "h", "f", "b", "t"]) g[w2] = A[w2] + (B[w2] - A[w2]) * e; return g; };
      const round = (v) => Math.sign(v) * Math.abs(v) ** (trunk ? .88 : .95);
      const point = gown ? gown.point : (an, j) => { const q = at6(j), si = round(Math.sin(an)) * q.h, co = Math.cos(an), x = q.x + n[0] * si, y = q.y + n[1] * si; let z = round(co) * (co > 0 ? q.f : q.b); if (trunk && co < 0) z -= rise(x, y) * Math.min(1, -co * 2.2); return [x, y, z + ahead(b, y)]; };
      // The chart.
      const [pg, X0, Y0, CW, CH] = charts[b.name], G = 48, V = 40, grid = []; for (let i = 0; i <= G; i++) for (let j = 0; j <= V; j++) grid.push(point((i / G * 2 - 1) * Math.PI, j / V));
      const look = grid.map((_, q) => { const i = q / (V + 1) | 0, j = q % (V + 1), g = (u, v) => grid[u * (V + 1) + v], p = g(Math.min(G, i + 1), j), o = g(Math.max(0, i - 1), j), u = g(i, Math.min(V, j + 1)), v = g(i, Math.max(0, j - 1)), A = [0, 1, 2].map((c) => p[c] - o[c]), B = [0, 1, 2].map((c) => u[c] - v[c]), N = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], l = Math.hypot(...N) || 1; return N[2] / l; });
      const sign2 = look[(G / 2) * (V + 1) + (V >> 1)] < 0 ? -1 : 1, mixGrid = (list2, i, j, c) => { const a2 = Math.min(G - 1, i | 0), b2 = Math.min(V - 1, j | 0), u = i - a2, v = j - b2, g = (p, q) => c === undefined ? list2[p * (V + 1) + q] : list2[p * (V + 1) + q][c]; return (g(a2, b2) * (1 - u) + g(a2 + 1, b2) * u) * (1 - v) + (g(a2, b2 + 1) * (1 - u) + g(a2 + 1, b2 + 1) * u) * v; };
      const take = (page2, x, y) => { const u = Math.max(0, Math.min(PAGE_W - 1.01, x * PAGE_W / W - .5)), v = Math.max(0, Math.min(PAGE_H - 1.01, y * PAGE_H / H - .5)), x0 = u | 0, y0 = v | 0, e = u - x0, g = v - y0, q = (y0 * PAGE_W + x0) * 3, w2 = q + PAGE_W * 3; return [0, 1, 2].map((c) => (page2[q + c] * (1 - e) + page2[q + 3 + c] * e) * (1 - g) + (page2[w2 + c] * (1 - e) + page2[w2 + 3 + c] * e) * g); };
      // The cloth at both edges, a few cells inside the outline.
      const edge = [-1, 1].map((side) => { const raw = Array.from({ length: CH }, (_, v) => { const q = at6(v / (CH - 1)), t = [0, 0, 0]; let c2 = 0; for (let e = .74; e <= .92; e += .045) { const p = take(src2, ...gown ? gown.side(v / (CH - 1), side, e) : pic(q.x + n[0] * side * q.h * e, q.y + n[1] * side * q.h * e, v / (CH - 1), side * q.h * e)); c2++; for (let c = 0; c < 3; c++) t[c] += p[c]; } return t.map((w2) => w2 / c2); }); const calm = gown ? CH * .2 | 0 : 3; return raw.map((_, v) => { const t = [0, 0, 0]; let c2 = 0; for (let e = -calm; e <= calm; e++) { const q = raw[v + e]; if (q) { c2++; for (let c = 0; c < 3; c++) t[c] += q[c]; } } return t.map((w2) => w2 / c2); }); });
      for (let v = 0; v < CH; v++) for (let u = 0; u < CW; u++) {
        const i = u / (CW - 1) * G, j = v / (CH - 1) * V, x = mixGrid(grid, i, j, 0), y = mixGrid(grid, i, j, 1), nz = mixGrid(look, i, j) * sign2, an = (i / G * 2 - 1) * Math.PI, wf = open01(.16, .5, nz), wb = open01(.16, .5, -nz), ws = 1 - wf - wb, o = ((Y0 + v) * PAGE_W + X0 + u) * 3;
        const spot3 = other ? pic(x, y, j / V, round(Math.sin(an)) * at6(j / V).h) : [x, y], F = wf ? take(src2, ...spot3) : null, K = !wb ? null : gown ? edge[0][v].map((c0, c) => { const e = open01(-.85, .85, Math.sin(an)), t = c0 + (edge[1][v][c] - c0) * e; return t * (.92 + .12 * Math.sin(an * 11)) * (1 - .12 * j / V); }) : take(trunk ? back : src2, ...spot3), E2 = edge[Math.sin(an) > 0 ? 1 : 0][v], fold3 = ws > .02 ? 1 + .05 * Math.sin(u * .55 + v * .035) + .035 * Math.sin(u * .23 - v * .06) - .06 : 1;
        for (let c = 0; c < 3; c++) paper[pg][o + c] = (F ? F[c] * wf : 0) + (K ? K[c] * wb * (trunk ? 1 : .94) : 0) + E2[c] * ws * fold3;
      }
      // The net.
      const pos = [], uv = [], idx = [], pivot = place(b, b.joint[0], b.joint[1], ahead(b, b.joint[1])), put = (p, u, v) => { const q = place(b, p[0], p[1], p[2]); pos.push(q[0] - pivot[0], q[1] - pivot[1], q[2] - pivot[2]); const U = (X0 + .5 + u * (CW - 1)) / PAGE_W, V2 = (Y0 + .5 + v * (CH - 1)) / PAGE_H; uv.push(((pg & 1) + U) / 2, 1 - ((pg >> 1) + V2) / 2); };
      for (let i = 0; i <= ROUND2; i++) for (let j = 0; j <= TALL2; j++) put(point(((i % ROUND2) / ROUND2 * 2 - 1) * Math.PI, j / TALL2), i / ROUND2, j / TALL2);
      if (gown) for (let v = 0; v < 344; v++) for (const u of [408, 409]) for (let c = 0; c < 3; c++) paper[2][(v * PAGE_W + u) * 3 + c] = (edge[0][CH >> 1][c] + edge[1][CH >> 1][c]) * .14;
      const spot2 = (i, j) => i * (TALL2 + 1) + j, tris = []; for (const j of [0, TALL2]) { const q = at6(j / TALL2), cap = gown ? gown.middle(j / TALL2) : [q.x, q.y, (q.f - q.b) / 2 + ahead(b, q.y)]; put(cap, .5, j / TALL2); }
      const top2 = pos.length / 3 - 2, end2 = top2 + 1;
      for (let i = 0; i < ROUND2; i++) { for (let j = 0; j < TALL2; j++) tris.push([spot2(i, j), spot2(i, j + 1), spot2(i + 1, j)], [spot2(i + 1, j), spot2(i, j + 1), spot2(i + 1, j + 1)]); tris.push([top2, spot2(i, 0), spot2(i + 1, 0)]); if (!gown) tris.push([spot2(i, TALL2), end2, spot2(i + 1, TALL2)]); }
      if (gown) { const dark = () => { uv[uv.length - 2] = (408.8 / PAGE_W) / 2; uv[uv.length - 1] = 1 - (1 + 100 / PAGE_H) / 2; }, from4 = pos.length / 3; for (let i = 0; i < ROUND2; i++) { put(point((i / ROUND2 * 2 - 1) * Math.PI, 1), 0, 0); dark(); } put(gown.middle(1), 0, 0); dark(); for (let i = 0; i < ROUND2; i++) tris.push([from4 + i, from4 + ROUND2, from4 + (i + 1) % ROUND2]); }
      let volume = 0; const P3 = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; for (const [p, q, o] of tris) { const A = P3(p), B = P3(q), C = P3(o); volume += A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0]); }
      for (const t of tris) idx.push(...(volume < 0 ? [t[0], t[2], t[1]] : t));
      const sums = new Map(), key = (i) => [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 1e5)).join(), nor = new Array(pos.length).fill(0);
      for (let q = 0; q < idx.length; q += 3) { const [A, B, C] = [P3(idx[q]), P3(idx[q + 1]), P3(idx[q + 2])], u = [0, 1, 2].map((c) => B[c] - A[c]), v = [0, 1, 2].map((c) => C[c] - A[c]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const w2 of [key(idx[q]), key(idx[q + 1]), key(idx[q + 2])]) { let g = sums.get(w2); if (!g) sums.set(w2, g = [0, 0, 0]); for (let c = 0; c < 3; c++) g[c] += N[c]; } }
      for (let i = 0; i < pos.length / 3; i++) { const g = sums.get(key(i)) || [0, 0, 1], l = Math.hypot(...g); for (let c = 0; c < 3; c++) nor[i * 3 + c] = l > 1e-14 ? g[c] / l : c === 2 ? 1 : 0; }
      const out = { name: b.name, parent: b.parent || null, pivot, position: pos, uv, index: idx, normal: nor };
      if (gown) out.hang = hangOf(pos, pivot);
      return out;
    };

    /* A hand: a palm that hangs beside the thigh with the thumb ahead, four fingers and the thumb. The card shows it nearly from
       its edge, so the shape is the race's own; length, a fist or open fingers and every colour come from the card. */
    const HANDS = { human: [.0245, 1], ustur: [.027, 1.05], sogmian: [.0235, 1], mierese: [.021, 1], high: [.031, .8], profound: [.029, .8] };
    const handOf = (b) => {
      const q = body[b.side], other = body[b.side === "R" ? "L" : "R"], wr = at(q.wr), tip = at(q.tip), far = (p) => Math.hypot(at(p.tip)[0] - at(p.wr)[0], at(p.tip)[1] - at(p.wr)[1]), [wide0, slim] = HANDS[kind.split(" ")[0]], palm0 = tallCells * wide0 * (kind === "ustur 2" ? 1.22 : 1);
      const seen = far(q), d = [(tip[0] - wr[0]) / seen, (tip[1] - wr[1]) / seen], into = b.side === "R" ? 1 : -1, n = d[1] * into > 0 ? [d[1], -d[0]] : [-d[1], d[0]];
      // The rows of the card's hand: where its middle is and which colour it has there.
      // Only the outer part of a row is surely the hand: behind the inner one there may be a holster, a pocket or a skirt.
      const { m } = masks[b.id], good = []; let broad = 0;
      for (let t = 0; t <= seen * 1.12; t += 1) {
        const line = []; for (let e = -b.r * 1.9; e <= b.r * 1.9; e += .7) { const x = Math.round(wr[0] + d[0] * t + n[0] * e), y = Math.round(wr[1] + d[1] * t + n[1] * e), o = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && m[o] && owner[o] === b.id) line.push([e, o * 3]); }
        if (line.length < 4) continue; if (t > seen * .2) broad = Math.max(broad, line.length * .35);
        const part = line.slice(1, Math.max(4, Math.ceil(line.length * .36))), mid = (part[0][0] + part[part.length - 1][0]) / 2;
        good.push({ t, x: wr[0] + d[0] * t + n[0] * mid, y: wr[1] + d[1] * t + n[1] * mid, n, half: (part[part.length - 1][0] - part[0][0]) / 2, c: [0, 1, 2].map((g) => part.reduce((v, [, o]) => v + rgb[o + g], 0) / part.length) });
      }
      if (good.length < 4) return null;
      const own = good.filter((g) => g.t > seen * .08 && g.t < seen * .62), known = own.length ? own : good, apart = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2]);
      // At the finger tips the card often has the trousers behind the hand: those rows do not count.
      const skin2 = good.filter((g) => g.t <= seen * .62 || known.some((o) => apart(o.c, g.c) < 70)), last = broad, fist = kind === "ustur 1" ? b.side === "L" || broad > seen * .45 : kind === "mierese male";
      const palm = palm0 * (fist ? 1.16 : 1);
      const rowAt = (t) => skin2.reduce((a, g) => Math.abs(g.t - t) < Math.abs(a.t - t) ? g : a);
      const L = Math.max(seen, far(other) * .95, palm0 * 3) * (fist ? 1.05 : 1), deep = Math.max(palm * .4, Math.min(palm * .62, last * .8)) * (fist ? 1.12 : 1);
      const pos = [], uv = [], idx = [], nor = [], pivot = place(b, b.joint[0], b.joint[1], ahead(b, b.joint[1]));
      const card2 = (a, t, z) => { const x = wr[0] + d[0] * t + n[0] * a, y = wr[1] + d[1] * t + n[1] * a, p = place(b, x, y, z + ahead(b, y)); return p.map((v, c) => v - pivot[c]); };
      const sub3 = (a, c) => a.map((v, g) => v - c[g]), unit3 = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross3 = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
      /* points: [across, along, ahead, radius across, radius ahead]; skinT: where on the card its colour is; slot: -1…1 over the picture. */
      const digit = (points, skinT, slot, sides) => {
        const N = points.length, rings = [], first = pos.length / 3, way = points.map((_, g) => unit3(sub3(points[Math.min(N - 1, g + 1)].slice(0, 3), points[Math.max(0, g - 1)].slice(0, 3))));
        const cap = (g, sign) => [.92, .55].map((c) => { const p = points[g], h = Math.sqrt(1 - c * c) * Math.min(p[3], p[4]) * sign; return { c: [0, 1, 2].map((e) => p[e] + way[g][e] * h), r: [p[3] * c, p[4] * c], g }; });
        rings.push(...cap(0, -1).reverse(), ...points.map((p, g) => ({ c: p.slice(0, 3), r: [p[3], p[4]], g })), ...cap(N - 1, 1));
        const paint = (g, turn) => { const row = rowAt(skinT[g]), off = Math.max(-.62, Math.min(.62, slot * .45 + Math.sin(turn) * .2)) * row.half; uv.push(...uvAt(0, row.x + row.n[0] * off, row.y + row.n[1] * off)); };
        for (const q2 of rings) { const w3 = way[q2.g], ref = Math.abs(w3[2]) > .85 ? [0, 1, 0] : [0, 0, 1], u = unit3(cross3(w3, ref)), v = cross3(u, w3); for (let e = 0; e < sides; e++) { const an = e / sides * Math.PI * 2, c = [0, 1, 2].map((g) => q2.c[g] + u[g] * Math.cos(an) * q2.r[0] + v[g] * Math.sin(an) * q2.r[1]); pos.push(...card2(...c)); paint(q2.g, an); } }
        for (const g of [0, rings.length - 1]) { pos.push(...card2(...rings[g].c)); paint(rings[g].g, 0); }
        const tris = [], a0 = (g, e) => first + g * sides + e % sides, end = first + rings.length * sides; for (let g = 0; g < rings.length - 1; g++) for (let e = 0; e < sides; e++) tris.push([a0(g, e), a0(g + 1, e), a0(g, e + 1)], [a0(g, e + 1), a0(g + 1, e), a0(g + 1, e + 1)]); for (let e = 0; e < sides; e++) tris.push([end, a0(0, e), a0(0, e + 1)], [end + 1, a0(rings.length - 1, e + 1), a0(rings.length - 1, e)]);
        let volume = 0; const P = (g) => [0, 1, 2].map((c) => pos[g * 3 + c] - pos[first * 3 + c]); for (const t of tris) { const [A, B, C] = t.map(P); volume += A.reduce((v, x, g) => v + x * cross3(B, C)[g], 0); } const sums = Array.from({ length: pos.length / 3 - first }, () => [0, 0, 0]);
        for (const t of tris) { const o = volume < 0 ? [t[0], t[2], t[1]] : t, [A, B, C] = o.map(P), N3 = cross3(sub3(B, A), sub3(C, A)); idx.push(...o); for (const g of o) for (let c = 0; c < 3; c++) sums[g - first][c] += N3[c]; } for (const g of sums) nor.push(...unit3(g));
      };
      digit([[0, -L * .16, 0, deep * .82, palm * .66], [0, L * .06, 0, deep * .86, palm * .72], [0, L * .28, 0, deep, palm * .98], [deep * .08, L * .48, 0, deep * .92, palm * 1], [deep * .14, L * .56, 0, deep * .66, palm * .9]], [0, .1, .28, .45, .5].map((v) => v * L), 0, lite ? 8 : 14);
      const claw = tufted ? .42 : .74;
      [[.72, .43, .235], [.25, .49, .245], [-.23, .46, .235], [-.68, .37, .205]].forEach(([z, long, thick], g) => {
        const bends = fist ? [.5, 1.9, 3.1] : [.12 + g * .03, .4 + g * .05, .72 + g * .06], rad = thick * palm * slim, bone = long * L * (fist ? .8 : 1), points = [[deep * .1, L * .47, z * palm, rad, rad]], skinT = [L * .47]; let a = deep * .1, t = L * .54, run = .54 * L;
        points.push([a, t, z * palm, rad * 1.04, rad * 1.04]); skinT.push(run); [.4, .32, .28].forEach((part, e) => { a += Math.sin(bends[e]) * bone * part; t += Math.cos(bends[e]) * bone * part; run += bone * part * (fist ? .4 : 1); const k3 = [.96, .88, claw][e]; points.push([a, t, z * palm * (1 - (e + 1) * .035), rad * k3, rad * k3]); skinT.push(run); });
        digit(points, skinT, z, lite ? 5 : 8);
      });
      const th = palm * .27 * slim; digit((fist ? [[deep * .1, .1, .5], [deep * .5, .28, .98], [deep * 1.2, .46, 1.05], [deep * 1.7, .56, .62]] : [[0, .08, .5], [deep * .3, .26, 1.02], [deep * .6, .42, 1.28], [deep * .85, .57, 1.3]]).map(([a, t, z], e) => [a, t * L, z * palm, th * [1.2, 1.12, .95, claw + .06][e], th * [1.2, 1.12, .95, claw + .06][e]]), [.1, .25, .4, .5].map((v) => v * L), .9, lite ? 5 : 8);
      return { name: b.name, parent: b.parent, pivot, position: pos, uv, index: idx, normal: nor };
    };

    const parts = list.map((b) => {
      if (b.name.startsWith("hand")) { const made = handOf(b); if (made) return made; }
      if (charts[b.name] && !(b.name === "skirt" && !dress)) { const made = barrel(b); if (made) return made; }
      const head = b.name === "head", { m, box } = head ? headMask : masks[b.id], z1 = head ? zoom : 1, ox = head ? hx0 : 0, oy = head ? hy0 : 0, STEP = (head ? HEAD_STEP : b.name.startsWith("hand") ? 3 : BODY_STEP) + (lite ? 2 : 0);
      const X = (x) => ox + x / z1, Y = (y) => oy + y / z1; // from the cells of this net to the cells of the card
      const card = [], pos = [], uv = [], idx = [], pivot = place(b, b.joint[0], b.joint[1], ahead(b, b.joint[1]));
      const out = { name: b.name, parent: b.parent || null, pivot, position: pos, uv, index: idx, normal: [] };
      if (box[2] < box[0] && !head) return out; // a bare skull has nothing beside it
      const d = depthOf(m), z = blow(m, box), inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x];
      const smooth = (f, x, y) => { const x0 = Math.max(0, Math.min(W - 2, x | 0)), y0 = Math.max(0, Math.min(H - 2, y | 0)), u = x - x0, v = y - y0, i = y0 * W + x0; return (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + W] * (1 - u) + f[i + W + 1] * u) * v; };
      // How thick the solid is on the middle line of the limb, spread out to its edges.
      const thick = new Float32Array(W * H * 3), tw = new Float32Array(W * H);
      for (let y = Math.max(1, box[1]); y <= Math.min(H - 2, box[3]); y++) for (let x = Math.max(1, box[0]); x <= Math.min(W - 2, box[2]); x++) { const i = y * W + x; if (m[i] && d[i] >= d[i - 1] && d[i] >= d[i + 1] && d[i] >= d[i - W] && d[i] >= d[i + W] && d[i] > 1.5) { thick[i * 3] = z[i]; tw[i] = 1; } }
      fill(thick, tw, W, H); const body3 = Float32Array.from({ length: W * H }, (_, i) => thick[i * 3]);
      const halfHead = head ? skull.half * z1 : 0, middleX = head ? (skull.axis - ox) * z1 : 0;
      let widest = 0; for (let i = 0; i < W * H; i++) if (tw[i] && m[i]) widest = Math.max(widest, body3[i]);
      // [front, back] of the solid on its middle line at x, y; a thin thing (an ear, a cord) stays thin.
      const deepAt = (x, y, R) => {
        const thin = Math.min(1, R / (widest * (head ? .62 : .5)));
        if (head) return [R * 1.04, R * 1.04];
        if (b.name === "torso") { const v = chart(X(x), Y(y))[1]; return [along(form.torso, v, 1) * bulk * tallCells * thin, along(form.torso, v, 2) * bulk * tallCells * thin]; }
        if (b.name === "skirt") { const v = chart(X(x), Y(y))[1], e = Math.max(.6, 1 - Math.max(0, v - 1) * .25); return [along(form.torso, 1.1, 1) * bulk * tallCells * e * thin, along(form.torso, 1.1, 2) * bulk * tallCells * e * thin * .9]; }
        const q = R * form.limb, t = b.arm ? 0 : Math.max(0, Math.min(1, (Y(y) - b.seg[0][0][1]) / Math.max(1, b.seg[0][1][1] - b.seg[0][0][1])));
        // The front of the thigh and the calf behind the shin.
        const s2 = b.name.startsWith("thigh") ? [.14 - .14 * t, .34 * (1 - t) ** 1.5] : b.name.startsWith("shin") ? [-.12 * Math.sin(Math.PI * t), .34 * Math.sin(Math.PI * Math.min(1, t * 1.35)) ** 2 * (t < .74 ? 1 : 0)] : [0, 0];
        if (b.name.startsWith("hand")) { const q = body[b.side], w2 = q.wr[1] * k, t2 = q.tip[1] * k, t3 = (y - w2) / Math.max(1, t2 - w2), palm = tallCells * (/^(high|profound)/.test(kind) ? .03 : kind === "ustur 2" ? .032 : kind.startsWith("mierese") ? .021 : .0245), shape = along([[-.4, .72], [0, .74], [.3, 1], [.6, .98], [.85, .84], [1.05, .6]], t3, 1); return [Math.max(R * .9, palm * shape * Math.min(1, .35 + thin)), Math.max(R * .9, palm * shape * Math.min(1, .35 + thin))]; }
        return [q * (1 + s2[0]), q * (1 + s2[1])];
      };
      // Signed distance, a little blurred: a smooth edge to lay the outer corners on.
      const soft = new Float32Array(W * H), tmp = new Float32Array(W * H), nm = new Uint8Array(W * H); for (let i = 0; i < nm.length; i++) nm[i] = m[i] ? 0 : 1; const dn = depthOf(nm);
      for (let i = 0; i < soft.length; i++) soft[i] = m[i] ? d[i] - .5 : .5 - dn[i];
      const y0 = Math.max(1, box[1] - 7), y1 = Math.min(H - 1, box[3] + 8), x0 = Math.max(1, box[0] - 7), x1 = Math.min(W - 1, box[2] + 8);
      for (let t = 0; t < 3; t++) { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * W + x; tmp[i] = (soft[i] * 4 + soft[i - 1] * 2 + soft[i + 1] * 2 + soft[i - W] * 2 + soft[i + W] * 2 + soft[i - W - 1] + soft[i - W + 1] + soft[i + W - 1] + soft[i + W + 1]) / 16; } for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) soft[y * W + x] = tmp[y * W + x]; }
      const inward = (x, y) => { const ax = smooth(soft, x + 1, y) - smooth(soft, x - 1, y), ay = smooth(soft, x, y + 1) - smooth(soft, x, y - 1), l = Math.hypot(ax, ay); return l > 1e-6 ? [ax / l, ay / l] : [0, 0]; };
      const nodes = new Map(), foot = b.name.startsWith("foot");
      const fp = 0, bp = head ? 2 : 0, vertex = (x, y, zz, page, sx, sy) => { const p = place(b, X(x), Y(y), zz / z1 + ahead(b, Y(y))); pos.push(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]); if (head && page === 2 && !aside(X(x))) { const t = Math.max(.06, Math.min(.85, (Y(sy) - skull.top) / (skull.bottom - skull.top))), v = .03 + .11 * Math.max(0, Math.min(1, (X(sx) - skull.axis) / skull.half * .4 + .5)); uv.push((1 + t) / 2, (1 - v) / 2); } else uv.push(...uvAt(page, X(sx), Y(sy))); if (head) card.push([X(x), Y(y), zz / z1]); return pos.length / 3 - 1; };
      const node = (gx, gy) => {
        const key = gy * 1000 + gx; if (nodes.has(key)) return nodes.get(key);
        let x = gx * STEP, y = gy * STEP, e = smooth(soft, x, y);
        // A corner on the rim of the net is laid on the outline itself.
        const edge = !(has(gx, gy) && has(gx - 1, gy) && has(gx, gy - 1) && has(gx - 1, gy - 1));
        if (edge) { for (let t = 0; t < 6; t++) { const g = inward(x, y), go = Math.max(-STEP * .6, Math.min(STEP * .6, e)); x -= g[0] * go; y -= g[1] * go; e = smooth(soft, x, y); } }
        // A flat front, a rounded shoulder, a side wall: the picture is stretched over the side as little as possible.
        const R = smooth(body3, x, y), c = edge ? 0 : Math.min(1, smooth(z, x, y) / Math.max(.01, R)), [df, db] = deepAt(x, y, R), wall = b.name.startsWith("hand") ? .8 : b.arm || b.leg ? .42 : head ? .5 : .42, swell = wall + (1 - wall) * c ** 1.35;
        let f = df * swell; let r = -db * swell; if (b.name === "torso" && !edge) r -= rise(X(x), Y(y)) * Math.min(1, e / 6);
        if (b.name === "skirt") r = f - 1.5 * k; // a strip of cloth in front of the legs, not a barrel
        if (head && Math.abs(x - middleX) <= halfHead * 1.6) { const e = beside(X(x), Y(y)) * z1; f += e; r += e; }
        if (foot) { const q = body[b.side], a = q.an[1] / 100 * H, t = Math.max(0, Math.min(1, (y - a) / Math.max(1, sole[b.side] - a))); const turned = Math.abs(q.toe[0] - q.an[0]) * .8; f += t * Math.max(3, 8.2 - turned * .75) * k; r -= t * 1.4 * k; }
        const g = inward(x, y), pull = Math.max(0, 1.6 * z1 - Math.max(0, e)), sx = x + g[0] * pull, sy = y + g[1] * pull;
        const n = { x, y, g, f, r, edge, front: vertex(x, y, f, fp, sx, sy), back: vertex(x, y, r, bp, sx, sy), ring: null }; nodes.set(key, n); return n;
      };
      // The wall between the two nets.
      const SEGMENTS = head ? 6 : 3, ring = (n) => n.ring ||= Array.from({ length: SEGMENTS + 1 }, (_, i) => {
        const t = i / SEGMENTS, zz = n.f + (n.r - n.f) * t, whole = b.name === "torso" || head;
        // Head and trunk: the skin of the back comes round to the front edge. Limbs: a narrow fold of the picture.
        const along = whole ? Math.min((n.f - n.r) * .8, smooth(body3, n.x, n.y) * .85) * (1 - t) + 1.6 * z1 : Math.min(2.6, (n.f - n.r) * .5, smooth(body3, n.x, n.y) * .5) * (1 - Math.abs(1 - 2 * t)) + 1.6;
        let sx = n.x + n.g[0] * along, sy = n.y + n.g[1] * along;
        return vertex(n.x, n.y, zz, head && !aside(X(n.x)) ? 2 : fp, sx, sy);
      });
      const any = (gx, gy) => { let n = 0; for (let y = 0; y <= STEP; y++) for (let x = 0; x <= STEP; x++) if (inside(gx * STEP + x, gy * STEP + y)) n++; return n > (STEP + 1) ** 2 * .5; };
      const cells = new Set(); for (let gy = Math.max(0, Math.floor(box[1] / STEP) - 1); gy <= box[3] / STEP + 1; gy++) for (let gx = Math.max(0, Math.floor(box[0] / STEP) - 1); gx <= box[2] / STEP + 1; gx++) if (any(gx, gy)) cells.add(gy * 1000 + gx);
      const has = (gx, gy) => cells.has(gy * 1000 + gx);
      for (const c of cells) {
        const gx = c % 1000, gy = c / 1000 | 0, q = [node(gx, gy), node(gx + 1, gy), node(gx + 1, gy + 1), node(gx, gy + 1)];
        idx.push(q[0].front, q[3].front, q[1].front, q[1].front, q[3].front, q[2].front, q[0].back, q[1].back, q[3].back, q[1].back, q[2].back, q[3].back);
        [[0, -1, 1, 0], [1, 0, 2, 1], [0, 1, 3, 2], [-1, 0, 0, 3]].forEach(([dx, dy, s, t]) => { if (has(gx + dx, gy + dy)) return; const A = ring(q[s]), B2 = ring(q[t]); for (let i = 0; i < SEGMENTS; i++) idx.push(A[i], B2[i + 1], B2[i], A[i], A[i + 1], B2[i + 1]); });
      }
      if (head && twins) {
        // The ear of the near side again, across the middle of the face.
        const n0 = card.length, more = new Map(), copy = (i) => { if (more.has(i)) return more.get(i); const [x, y, z] = card[i], u = x - skull.axis, side = u * skull.cos - z * skull.sin, deep3 = u * skull.sin + z * skull.cos, q = place(b, skull.axis - side * skull.cos + deep3 * skull.sin, y, deep3 * skull.cos + side * skull.sin); pos.push(q[0] - pivot[0], q[1] - pivot[1], q[2] - pivot[2]); uv.push(uv[i * 2], uv[i * 2 + 1]); more.set(i, pos.length / 3 - 1); return pos.length / 3 - 1; };
        for (let i = 0, all = idx.length; i < all; i += 3) if (idx[i] < n0 && card[idx[i]][1] < earLine + .5 && card[idx[i + 1]][1] < earLine + .5 && card[idx[i + 2]][1] < earLine + .5) idx.push(copy(idx[i]), copy(idx[i + 2]), copy(idx[i + 1]));
      }
      if (head) {
        const from = pos.length / 3, put = (p, u, v) => { const q = place(b, p[0], p[1], p[2]); pos.push(q[0] - pivot[0], q[1] - pivot[1], q[2] - pivot[2]); uv.push((1 + .003 + u * .994) / 2, (1 - .003 - v * .994) / 2); }, at4 = (i, j) => from + i * (TALL + 1) + j;
        for (let i = 0; i <= ROUND; i++) for (let j = 0; j <= TALL; j++) put(net[(i % ROUND) * (TALL + 1) + j], j / TALL, i / ROUND);
        const low = [0, 0, 0]; for (let i = 0; i < ROUND; i++) net[i * (TALL + 1) + TALL].forEach((v, n) => { low[n] += v / ROUND; }); put(low, 1, .5); const end = pos.length / 3 - 1, tris = [];
        for (let i = 0; i < ROUND; i++) { for (let j = 0; j < TALL; j++) { if (j) tris.push([at4(i, j), at4(i, j + 1), at4(i + 1, j)]); tris.push([at4(i + 1, j), at4(i, j + 1), at4(i + 1, j + 1)]); } tris.push([at4(i, TALL), end, at4(i + 1, TALL)]); }
        for (const t of tris) idx.push(...t);
      }
      // Round normals, shared by every corner that stands on the same spot.
      const N = new Float32Array(pos.length), spots = new Map(), spot = (i) => { const key = Math.round(pos[i * 3] * 1e5) + "," + Math.round(pos[i * 3 + 1] * 1e5) + "," + Math.round(pos[i * 3 + 2] * 1e5); let v = spots.get(key); if (!v) spots.set(key, v = [0, 0, 0]); return v; }, at3 = Array.from({ length: pos.length / 3 }, (_, i) => spot(i));
      for (let i = 0; i < idx.length; i += 3) { const [A, B2, C] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], ux = pos[B2] - pos[A], uy = pos[B2 + 1] - pos[A + 1], uz = pos[B2 + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const q of new Set([at3[A / 3], at3[B2 / 3], at3[C / 3]])) for (let c = 0; c < 3; c++) q[c] += n[c]; }
      at3.forEach((n, i) => { const l = Math.hypot(...n); if (l > 1e-12) for (let c = 0; c < 3; c++) N[i * 3 + c] = n[c] / l; else N[i * 3 + 2] = 1; });
      out.normal = Array.from(N);
      if (b.name === "skirt") out.hang = hangOf(pos, pivot);
      return out;
    });
    // Tails: a Profound Punaab has a thick furry one down to the floor, a Mierese two long ones from the back of the head.
    const tail = (name, parent, points, patch) => {
      const SIDES = 9, pos = [], uv = [], idx = [], nor = [], pivot = points[0].slice(0, 3).map((v) => v * tall), N = points.length;
      const spline = (t) => { const q = t * (N - 1), i = Math.min(N - 2, q | 0), f2 = q - i, P = (n) => points[Math.max(0, Math.min(N - 1, n))], [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)]; return a.map((_, n) => .5 * (2 * b[n] + (c[n] - a[n]) * f2 + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f2 * f2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f2 ** 3)); }, RINGS = 14;
      for (let k2 = 0; k2 <= RINGS; k2++) {
        const t = k2 / RINGS, q = spline(t), a = spline(Math.max(0, t - .02)), b = spline(Math.min(1, t + .02)), dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz) || 1, up = [0, -dz / l, dy / l], rad = k2 === 0 || k2 === RINGS ? 0 : Math.max(.002, q[3]);
        for (let e = 0; e <= SIDES; e++) { const w2 = (e % SIDES) / SIDES * Math.PI * 2, c = Math.cos(w2), n2 = Math.sin(w2), n = [c, up[1] * n2, up[2] * n2]; for (let i = 0; i < 3; i++) { pos.push((q[i] + n[i] * rad) * tall - pivot[i]); nor.push(n[i]); } const along = Math.abs((t * 2.2) % 2 - 1), over = Math.abs(e / SIDES * 2 - 1) * 2 - 1; uv.push(...uvAt(patch[4], patch[0] + (patch[2] - patch[0]) * (over + 1) / 2, patch[1] + (patch[3] - patch[1]) * along)); }
      }
      for (let k2 = 0; k2 < RINGS; k2++) for (let e = 0; e < SIDES; e++) { const a = k2 * (SIDES + 1) + e, b = a + SIDES + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      // The rings turn with the way the tail goes; look which side of the net is the outer one.
      let volume = 0; const V = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [V(idx[i]), V(idx[i + 1]), V(idx[i + 2])]; volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
      if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
      parts.push({ name, parent, pivot, position: pos, uv, index: idx, normal: nor });
    };
    if (body.tails === "hip") { const hold = along(form.torso, 1.02, 2) * bulk * .72, q = dress ? body.L : body.R, a = at(q.kn), b = at(q.an), wide = body.r[3] * k * .5, up = (ground - at(q.hip)[1]) / (ground - top); tail("tail", "torso", [[0, up + .03, -hold + .03, .03], [0, up - .03, -hold - .05, .044], [0, .17, -hold - .135, .052], [0, .085, -hold - .23, .047], [0, .065, -hold - .33, .034], [0, .1, -hold - .4, .012]], [a[0] - wide, a[1] + 2 * k, a[0] + wide, b[1] - 2 * k, 0]); }
    if (body.tails === "head") { const [x, y] = at(body.head), q = body.r[0] * k, u = (ground - y) / (ground - top), rear = (parts[0].position.reduce((m2, v, n) => n % 3 === 2 && v < m2 ? v : m2, 0) + parts[0].pivot[2]) / tall * .8, deep = depthOf(loose), i = deep.reduce((a, v, n) => v > deep[a] ? n : a, 0), e = deep[i] * .32, patch = deep[i] > 2 ? [i % W - e, (i / W | 0) - e * 2, i % W + e, (i / W | 0) + e * 2, 0] : [x - q * .4, y - q * .8, x + q * .4, y - q * .35, 0]; for (const [S, d] of [["R", -1], ["L", 1]]) tail("headtail_" + S, "head", [[d * .012, u + .004, rear + .012, .013], [d * .02, u - .012, rear - .026, .017], [d * .028, u - .1, rear - .045, .0155], [d * .036, u - .22, rear - .05, .012], [d * .05, u - .33, rear - .062, .008], [d * .068, u - .39, rear - .09, .003]], patch); }
    [1, 2].forEach((n) => { for (let y = 0; y < PAGE_H; y++) for (let x = 0; x < PAGE_W; x++) { const j = (y * PAGE_W + x) * 3, o = ((y + (n >> 1) * PAGE_H) * PAGE_W * 2 + x + (n & 1) * PAGE_W) * 4; atlas.data[o] = paper[n][j]; atlas.data[o + 1] = paper[n][j + 1]; atlas.data[o + 2] = paper[n][j + 2]; } });
    // A drone or a halo beside the head: one flat card of the picture, for the level to hang where it likes.
    const lone = [W, H, 0, 0]; for (let y = 0; y < floor * .8; y++) for (let x = 0; x < W; x++) if (!solid[y * W + x] && alpha[y * W + x] > .25) { let by = false; for (let v = -2; v <= 2 && !by; v++) for (let u = -2; u <= 2; u++) if (solid[(y + v) * W + x + u]) { by = true; break; } if (!by) { lone[0] = Math.min(lone[0], x); lone[1] = Math.min(lone[1], y); lone[2] = Math.max(lone[2], x); lone[3] = Math.max(lone[3], y); } }
    return { kind, height: tall, turn: skull.sin >= 0 ? Math.acos(skull.cos) : -Math.acos(skull.cos), parts, atlas, stray: lone[2] > lone[0] ? lone.map((v, i) => v / (i & 1 ? H : W)) : null };
  }

  /** A skirt or a strip of cloth goes with the legs: right, left are the angles of the thighs (rotation.x, forward is minus).
      The front hangs over the knee that is ahead, the back over the leg that is behind. Writes into out, returns it. */
  function drape(part, right, left, out = new Float32Array(part.position.length)) {
    const p = part.position, h = part.hang; if (!h) { for (let i = 0; i < p.length; i++) out[i] = p[i]; return out; }
    const ahead = Math.min(right, left), behind = Math.max(right, left), wide = Math.abs(h.legs[1] - h.legs[0]) || 1;
    for (let i = 0; i < p.length; i += 3) {
      const down = h.y - p[i + 1], side = Math.max(0, Math.min(1, (p[i] - h.legs[0]) / (h.legs[1] - h.legs[0] || wide))), own = right + (left - right) * side, front = Math.max(0, Math.min(1, p[i + 2] / .06 + .5));
      const far = own * .55 + (ahead * front + behind * (1 - front)) * .45, t = Math.max(0, Math.min(1, down / h.tall)), a = Math.max(-1.3, Math.min(1, far)) * t * t * (3 - 2 * t), c = Math.cos(a), s2 = Math.sin(a), y = -Math.max(0, down);
      out[i] = p[i]; if (down <= 0) { out[i + 1] = p[i + 1]; out[i + 2] = p[i + 2]; continue; }
      out[i + 1] = h.y + y * c - p[i + 2] * s2; out[i + 2] = y * s2 + p[i + 2] * c;
    }
    return out;
  }

  /* The outline of every body, 16 × 20 squares of the card, how full each is from 0 to 9: the mean of the 106 Crew of the roster.
     Each of them is recognised by the others alone (27.12.2026: 106 of 106). */
  const OUTLINES = {
    "high female": "00000000000000000000000000000000000002576200000000000399973000000000189999400000000016999920000000002699972000000000499999600000000169999992000000019899999600000005879999870000000879999997000000086999999400000008799999800000000799999980000000027999997000000000499899800000000049979980000000003443210000000000000000000000",
    "high male": "00000000000000000000001000000000000001766000000000000299952000000000299999300000000006999700000000124899985210000001899999830000001189999993000000039999999400000007999999980000001999999999300000197999998940000019799999893000000689999989100000035997896500000000498469400000000049868980000000003443210000000000000000000000",
    "human female": "00000001100000000000002980000000000000398000000000000038711000000000018996000000000004999900000000000669992000000000083998500000000007699950000000000689995000000000049999500000000001997930000000000186591000000000008438000000000001914800000000000380280000000000036018000000000004501950000000000570033100000000022000000000",
    "human male": "00000001000000000000001960000000000000296000000000000059710000000000059997000000000008999920000000001989994000000000276998600000000017699860000000001889997000000000079999600000000004998920000000000197690000000000009558000000000001924800000000000290470000000000027038000000000002702960000000000283123100000000002000000000",
    "mierese female": "00000000000000000000000450000000000000198000000000000007900000000000001780000000000000899300000000000389940000000000057986000000000003799610000000000369972000000000006998400000000000898500000000000037720000000000003571000000000000627100000000000050800000000000005060000000000000705000000000000020810000000000000010000000",
    "mierese male": "00000000100000000000000551000000000000198300000000000007830000000000014995000000000003999850000000000399994100000000055996530000000006299442100000000639934000000000047996500000000003988730000000000066660000000000007445000000000000724600000000000190360000000000007016000000000000500700000000000162194000000000025200100000",
    "profound female": "00000000000000000000000000000000000001222000000000000399820000000000029996000000000002899500000000000179910000000000059996100000000009999930000000005889988100000002947996830000000493899891000000038499997000000003969999400000000178999930000000002899691000000000089639100000000008702940000000001760043000000000000000000000",
    "profound male": "00000000000000000000000000000000000002845100000000000289931000000000149998200000000011899610000000011179941000000001169998100000000129999930000000005999994000000001969999810000000396999993000000039599999400000003979999930000000077997982000000003497491000000000059039200000000007903950000000001760143000000000000000000000",
    "sogmian female": "00000000000000000000001310000000000000695001100000000029200000000000005940000000000004999300000000000499950000000000045997000000000005799500000000000589950000000000058995000000000005899700000000000189880000000000039898000000000006779700000000000721660000000000061026000000000006100810000000000650053000000000001000000000",
    "sogmian male": "00000000000000000000001550000000000000189200000000000027833200000000039998100000000006999930000000000899995000000000097999800000000018799782000000001889976300000000099998540000000005988962000000000296694000000000029449400000000005924960000000000580394000000000056019300000000005600850000000000660079100000000000000100000",
    "ustur 1": "00000012210000000000001420000000000000197001000000010038720100000000179999100000000039999940000000003889985000000000756994910000000194699493000000008199966300000001829998530000000094968882000000003394691000000000039359100000000004915900000000000480480000000000045028000000000004401800000000000451385000000000033000000000",
    "ustur 2": "00000012200000000000001530000000000000498100100000001699961000000001899999810000000299999992000000039999999300000005979999960000000974999989200000196599997940000009369999657000000948999975910000088897796471000003479459611000000018925961000000002881195100000000175108700000000007500894000000001970014400000000011000000000"
  };
  /** Whose body is on the card. A wallet may send a Crew without its sex: then the outline tells. */
  function recognise(px, w, h, species, sex) {
    const named = String(sex || "").trim(), race = bodyFor(species, "male").split(" ")[0];
    if (race === "ustur" ? /[12]/.test(named) : /^(fe)?male$/i.test(named)) return bodyFor(species, named);
    const { alpha } = shrink(px, w, h, [0, 0, w, h], W, H), full = new Float32Array(320);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > .5) full[(y >> 4) * 16 + (x >> 4)] += 9 / 256;
    const apart = (kind) => { let t = 0; for (let n = 0; n < 320; n++) t += Math.abs(full[n] - OUTLINES[kind][n]); return t; };
    return Object.keys(OUTLINES).filter((kind) => kind.startsWith(race + " ")).sort((a, b) => apart(a) - apart(b))[0];
  }
  /** What bodyFor() reads back as the same body. */
  const sexOf = (kind) => kind === "ustur 1" ? "Body 1" : kind === "ustur 2" ? "Body 2" : kind.split(" ")[1];

  const api = { drape, BODIES, BACKS, bodyFor, recognise, sexOf, build };
  root.BCMCrewSolid = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  // In a worker of Crew Core (crewSolid() in crew-core.js): one card in, one figure out.
  if (typeof importScripts === "function" && typeof document === "undefined") root.onmessage = (event) => {
    const q = event.data || {};
    try {
      const sex = sexOf(recognise(q.pixels, q.width, q.height, q.species, q.sex)), made = build(q.pixels, q.width, q.height, q.species, sex, 1.8, q.suit, q.lite);
      const parts = made.parts.map((p) => ({ name: p.name, parent: p.parent, pivot: p.pivot, hang: p.hang || null, position: new Float32Array(p.position), normal: new Float32Array(p.normal), uv: new Float32Array(p.uv), index: new (p.position.length / 3 > 65535 ? Uint32Array : Uint16Array)(p.index) }));
      root.postMessage({ id: q.id, figure: { kind: made.kind, height: made.height, turn: made.turn, parts, atlas: made.atlas } }, [made.atlas.data.buffer, ...parts.flatMap((p) => [p.position.buffer, p.normal.buffer, p.uv.buffer, p.index.buffer])]);
    } catch (error) { root.postMessage({ id: q.id, error: String(error && error.message || error) }); }
  };
})(typeof window !== "undefined" ? window : globalThis);
