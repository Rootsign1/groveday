(function () {
  const Grove = (window.Grove = window.Grove || {});

  const GOLDEN_ANGLE = 2.399963229728653;

  function seededRand(seed) {
    let x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * Computes a lush, dense, center-outward phyllotaxis forest layout:
   * - The very first tree grows right at the heart of the island (0, 0).
   * - Subsequent trees radiate smoothly outward in chronological order like natural
   *   annual growth rings, with snug woodland canopy spacing (no bald center hole,
   *   no scattered empty gaps).
   * - The meadow shoreline, scenic pond, garden stone lantern, and stepping stones
   *   gracefully expand along the sunny perimeter of the forest.
   */
  function computeForestLayout(entries, habits) {
    const habitOrder = {};
    (habits || []).forEach((h, i) => { habitOrder[h.id] = h.order || i + 1; });

    // Strict chronological ordering so older trees stay at the heart and new days grow outward
    const sortedEntries = (entries || []).slice().sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const oa = habitOrder[a.habitId] || 99;
      const ob = habitOrder[b.habitId] || 99;
      if (oa !== ob) return oa - ob;
      return a.id.localeCompare(b.id);
    });

    const dateIndexMap = new Map();
    let dayCounter = 0;

    // Compact lush spacing: Voronoi neighbor distance ~1.18 tile units -> rich continuous canopy
    const SPACING = 0.68;
    const nodes = [];

    sortedEntries.forEach((entry, idx) => {
      if (!dateIndexMap.has(entry.date)) {
        dateIndexMap.set(entry.date, dayCounter++);
      }
      const dayIdx = dateIndexMap.get(entry.date);
      const hSeed = entry.seed || Grove.Models.hashString(entry.id);

      let wx = 0;
      let wy = 0;
      if (idx > 0) {
        const r = SPACING * Math.sqrt(idx);
        const angle = idx * GOLDEN_ANGLE + 0.35;
        // Tiny organic jitter so it feels naturally grown, never rigid or messy
        const jx = (seededRand(hSeed * 31.7) - 0.5) * 0.14;
        const jy = (seededRand(hSeed * 71.3) - 0.5) * 0.14;
        wx = Math.cos(angle) * r + jx;
        wy = Math.sin(angle) * r + jy;
      }

      nodes.push({
        id: entry.id,
        entry,
        dayIdx,
        wx,
        wy,
        depth: wx + wy
      });
    });

    // Light local trunk-separation pass so trunks never stack directly on top of each other
    const minSep = 0.72;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const startJ = Math.max(0, i - 36);
        const endJ = Math.min(nodes.length, i + 36);
        for (let j = startJ; j < endJ; j++) {
          if (j <= i) continue;
          const b = nodes[j];
          const dx = b.wx - a.wx;
          const dy = b.wy - a.wy;
          const dist = Math.hypot(dx, dy);
          if (dist < minSep) {
            const push = (minSep - dist) * 0.5;
            const ang = dist > 0.001 ? Math.atan2(dy, dx) : (i + j);
            const px = Math.cos(ang) * push;
            const py = Math.sin(ang) * push;
            // Keep the very first center tree anchored near (0, 0)
            if (i === 0) {
              b.wx += px * 2;
              b.wy += py * 2;
            } else {
              a.wx -= px;
              a.wy -= py;
              b.wx += px;
              b.wy += py;
            }
          }
        }
      }
    }

    let maxTreeDist = 0;
    nodes.forEach((n) => {
      n.depth = n.wx + n.wy;
      const dist = Math.hypot(n.wx, n.wy);
      if (dist > maxTreeDist) maxTreeDist = dist;
    });

    // Cozy island rim framing the central forest nicely (no excessive empty border)
    const islandRadius = nodes.length === 0 ? 3.8 : Math.max(3.8, maxTreeDist + 1.65);

    // Place scenic meadow pond peacefully along the left-front shore outside the forest canopy
    const pondDist = nodes.length === 0 ? 1.85 : (maxTreeDist + 0.92);
    const pondAngle = 2.42;
    const ponds = [
      {
        wx: Math.cos(pondAngle) * pondDist,
        wy: Math.sin(pondAngle) * pondDist,
        rx: 0.88,
        ry: 0.64,
        rot: 0.2
      }
    ];

    // Place warm garden stone lantern near center when empty, or at the welcoming front-right forest entrance once trees grow
    const lanternPos = nodes.length === 0
      ? { wx: 0, wy: 0, showRing: true }
      : {
          wx: Math.cos(0.72) * (maxTreeDist + 0.82),
          wy: Math.sin(0.72) * (maxTreeDist + 0.82),
          showRing: false
        };

    // Short welcoming stepping-stone path leading from shoreline toward the lantern/forest entrance
    const steppingStones = [];
    const pathBaseAng = 0.72;
    for (let i = 0; i < 6; i++) {
      const dist = (nodes.length === 0 ? 0.75 : maxTreeDist + 0.55) + i * 0.24;
      if (dist > islandRadius - 0.5) break;
      const ang = pathBaseAng + Math.sin(i * 0.6) * 0.08 + 0.14;
      steppingStones.push({
        wx: Math.cos(ang) * dist,
        wy: Math.sin(ang) * dist,
        size: 0.14 + seededRand(i * 13.1) * 0.05,
        rot: seededRand(i * 7.7) * Math.PI
      });
    }

    // Build organic meadow island polygon contour (72 smooth vertices)
    const coastPoints = [];
    const segs = 72;
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const wobble = 1 + 0.042 * Math.sin(ang * 3 + 0.45) + 0.024 * Math.cos(ang * 5 - 0.9) + 0.012 * Math.sin(ang * 7 + 1.2);
      const r = islandRadius * wobble;
      coastPoints.push({ wx: Math.cos(ang) * r, wy: Math.sin(ang) * r });
    }

    // Gentle meadow wildflowers, bushes & pebbles primarily framing the sunny rim & woodland edges
    const decor = [];
    const decorCount = Math.min(180, Math.max(28, Math.floor(islandRadius * 14)));
    for (let i = 0; i < decorCount; i++) {
      const rimBias = seededRand(i * 17.3 + 2.1);
      const r = nodes.length === 0
        ? (0.85 + Math.sqrt(rimBias) * (islandRadius - 1.35))
        : (Math.max(0.5, maxTreeDist - 0.4) + rimBias * (islandRadius - Math.max(0.5, maxTreeDist - 0.4) - 0.55));
      const ang = seededRand(i * 29.7 + 5.3) * Math.PI * 2;
      const wx = Math.cos(ang) * r;
      const wy = Math.sin(ang) * r;

      let blocked = false;
      for (const p of ponds) {
        if (Math.hypot(wx - p.wx, wy - p.wy) < Math.max(p.rx, p.ry) + 0.35) {
          blocked = true;
          break;
        }
      }
      if (!blocked && Math.hypot(wx - lanternPos.wx, wy - lanternPos.wy) < 0.65) {
        blocked = true;
      }
      if (blocked) continue;

      const kindRoll = seededRand(i * 41.9);
      let kind = 'grass';
      if (kindRoll < 0.42) kind = 'flower';
      else if (kindRoll < 0.58) kind = 'pebble';
      else if (kindRoll < 0.72) kind = 'bush';

      const colorRoll = seededRand(i * 63.1);
      const flowerColor = colorRoll < 0.42 ? '#fff8df' : (colorRoll < 0.74 ? '#f7d56e' : '#e6bce4');

      decor.push({
        wx,
        wy,
        depth: wx + wy,
        kind,
        scale: 0.72 + seededRand(i * 53.3) * 0.48,
        color: flowerColor,
        seed: seededRand(i * 89.1)
      });
    }

    // Memory nodes (trees with written notes, chronological)
    const memoryNodes = nodes
      .filter((n) => n.entry.note && n.entry.note.trim().length > 0)
      .sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.id.localeCompare(b.id));

    return {
      nodes,
      memoryNodes,
      islandRadius,
      coastPoints,
      ponds,
      lanternPos,
      steppingStones,
      decor
    };
  }

  Grove.ForestLayout = {
    computeForestLayout
  };
})();
