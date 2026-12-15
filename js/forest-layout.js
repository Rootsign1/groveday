(function () {
  const Grove = (window.Grove = window.Grove || {});

  const GOLDEN_ANGLE = 2.399963229728653;
  const BASE_ISLAND_RADIUS = 10.6; // Grand starter island (fits ~230+ trees before expanding endlessly)

  function seededRand(seed) {
    let x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * Computes a grand, welcoming 2.5D island with center-outward dense woodland,
   * pastoral landmarks (lotus ponds, curving meadow brook + wooden footbridge,
   * quiet grazing deer, woodland reading pavilion, stone lantern), and concentric
   * drifting morning mist clouds that retreat ring-by-ring as the forest grows.
   */
  function computeForestLayout(entries, habits) {
    const habitOrder = {};
    (habits || []).forEach((h, i) => { habitOrder[h.id] = h.order || i + 1; });

    const sortedEntries = (entries || []).slice().sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const oa = habitOrder[a.habitId] || 99;
      const ob = habitOrder[b.habitId] || 99;
      if (oa !== ob) return oa - ob;
      return a.id.localeCompare(b.id);
    });

    // Fixed serene pastoral landmarks tucked around the grand island
    const lanternPos = { wx: 1.55, wy: 0.95, showRing: sortedEntries.length === 0 };

    const ponds = [
      { wx: -3.25, wy: 2.25, rx: 1.08, ry: 0.8, hasLotus: true },
      { wx: 6.3, wy: -4.4, rx: 1.24, ry: 0.88, hasLotus: true }
    ];

    const brookPoints = [
      { wx: 4.1, wy: -3.0 },
      { wx: 5.05, wy: -1.35 },
      { wx: 5.25, wy: 0.45 },
      { wx: 4.45, wy: 2.25 },
      { wx: 3.1, wy: 3.9 }
    ];

    const bridge = { wx: 5.18, wy: -0.35, depth: 5.18 - 0.35 };

    const easterEggs = [
      { id: 'deer_1', kind: 'deer', wx: -5.1, wy: -2.85, scale: 1.0, hasAntlers: true, seed: 0.21 },
      { id: 'deer_2', kind: 'deer', wx: -5.85, wy: -2.2, scale: 0.78, hasAntlers: false, seed: 0.73 },
      { id: 'pavilion', kind: 'pavilion', wx: 2.15, wy: 6.65, scale: 1.0, seed: 0.44 }
    ];

    // Obstacles that trees naturally grow AROUND (never blocking ponds/bridge/deer/pavilion)
    const obstacles = [
      { wx: lanternPos.wx, wy: lanternPos.wy, r: 0.78 },
      { wx: bridge.wx, wy: bridge.wy, r: 1.05 }
    ];
    ponds.forEach((p) => obstacles.push({ wx: p.wx, wy: p.wy, r: Math.max(p.rx, p.ry) + 0.55 }));
    brookPoints.forEach((bp) => obstacles.push({ wx: bp.wx, wy: bp.wy, r: 0.78 }));
    easterEggs.forEach((eg) => obstacles.push({ wx: eg.wx, wy: eg.wy, r: eg.kind === 'pavilion' ? 1.25 : 0.85 }));

    const dateIndexMap = new Map();
    let dayCounter = 0;

    // Dense, lush center-outward phyllotaxis woodland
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

    // Gentle local separation + obstacle avoidance so trees frame landmarks organically
    const minSep = 0.72;
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        // Avoid landmarks (except keep very first tree right at island heart (0,0))
        if (i > 0) {
          for (const ob of obstacles) {
            const dx = a.wx - ob.wx;
            const dy = a.wy - ob.wy;
            const d = Math.hypot(dx, dy);
            if (d < ob.r) {
              const ang = d > 0.001 ? Math.atan2(dy, dx) : (i * 0.9);
              a.wx = ob.wx + Math.cos(ang) * (ob.r + 0.08);
              a.wy = ob.wy + Math.sin(ang) * (ob.r + 0.08);
            }
          }
        }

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

    // Grand starter island that expands endlessly once filled beyond ~230 trees
    const islandRadius = Math.max(BASE_ISLAND_RADIUS, maxTreeDist + 2.4);

    // Cleared sunlit exploration radius grows smoothly ring-by-ring with your forest
    const clearedRadius = nodes.length === 0 ? 2.75 : Math.max(3.0, maxTreeDist + 1.55);

    // Gentle stepping-stone trail meandering from central stone lantern toward the meadow footbridge
    const steppingStones = [];
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const wx = 1.6 + t * 3.1 + Math.sin(t * Math.PI) * 0.45;
      const wy = 0.85 - t * 1.1 + Math.sin(t * Math.PI * 1.5) * 0.28;
      steppingStones.push({
        wx,
        wy,
        size: 0.14 + seededRand(i * 13.1) * 0.05,
        rot: seededRand(i * 7.7) * Math.PI
      });
    }

    // Organic grand island shoreline polygon (88 smooth vertices)
    const coastPoints = [];
    const segs = 88;
    for (let i = 0; i < segs; i++) {
      const ang = (i / segs) * Math.PI * 2;
      const wobble =
        1 +
        0.046 * Math.sin(ang * 3 + 0.45) +
        0.026 * Math.cos(ang * 5 - 0.9) +
        0.013 * Math.sin(ang * 7 + 1.2);
      const r = islandRadius * wobble;
      coastPoints.push({ wx: Math.cos(ang) * r, wy: Math.sin(ang) * r });
    }

    // Wildflowers, bushes, grass tufts & pebbles distributed tastefully across the whole grand island
    const decor = [];
    const decorCount = Math.min(340, Math.floor(islandRadius * islandRadius * 2.1));
    for (let i = 0; i < decorCount; i++) {
      const u = seededRand(i * 17.3 + 2.1);
      const r = 1.05 + Math.sqrt(u) * (islandRadius - 1.65);
      const ang = seededRand(i * 29.7 + 5.3) * Math.PI * 2;
      const wx = Math.cos(ang) * r;
      const wy = Math.sin(ang) * r;

      let blocked = false;
      for (const ob of obstacles) {
        if (Math.hypot(wx - ob.wx, wy - ob.wy) < ob.r * 0.88) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const kindRoll = seededRand(i * 41.9);
      let kind = 'grass';
      if (kindRoll < 0.4) kind = 'flower';
      else if (kindRoll < 0.56) kind = 'pebble';
      else if (kindRoll < 0.7) kind = 'bush';

      const colorRoll = seededRand(i * 63.1);
      const flowerColor = colorRoll < 0.42 ? '#fff8df' : (colorRoll < 0.74 ? '#f7d56e' : '#e6bce4');

      decor.push({
        wx,
        wy,
        depth: wx + wy,
        kind,
        scale: 0.72 + seededRand(i * 53.3) * 0.5,
        color: flowerColor,
        seed: seededRand(i * 89.1)
      });
    }

    // Concentric drifting morning mist cloud puffs covering unexplored outer rings
    const mistClouds = [];
    const mistStartR = clearedRadius + 0.35;
    if (mistStartR < islandRadius - 0.3) {
      let ringR = mistStartR;
      let ringIdx = 0;
      while (ringR < islandRadius - 0.25) {
        const count = Math.max(10, Math.round(ringR * 2.75));
        for (let j = 0; j < count; j++) {
          const baseAng = (j / count) * Math.PI * 2 + ringIdx * 0.43;
          const jitterR = (seededRand(ringIdx * 101 + j * 17.3) - 0.5) * 0.55;
          const rr = Math.min(islandRadius - 0.35, Math.max(mistStartR, ringR + jitterR));
          const ang = baseAng + (seededRand(ringIdx * 53 + j * 31.1) - 0.5) * 0.18;
          const depthFactor = Math.min(1, (rr - clearedRadius) / 2.2);
          mistClouds.push({
            wx: Math.cos(ang) * rr,
            wy: Math.sin(ang) * rr,
            rx: 56 + seededRand(ringIdx * 71 + j * 13.7) * 42,
            ry: 24 + seededRand(ringIdx * 29 + j * 19.1) * 18,
            alpha: 0.22 + depthFactor * 0.34,
            driftSpeed: 0.28 + seededRand(ringIdx * 37 + j * 11.3) * 0.26,
            phase: seededRand(ringIdx * 83 + j * 23.9) * Math.PI * 2
          });
        }
        ringR += 1.48;
        ringIdx++;
      }
    }

    // Memory nodes (trees with written notes, chronological)
    const memoryNodes = nodes
      .filter((n) => n.entry.note && n.entry.note.trim().length > 0)
      .sort((a, b) => a.entry.date.localeCompare(b.entry.date) || a.id.localeCompare(b.id));

    return {
      nodes,
      memoryNodes,
      islandRadius,
      clearedRadius,
      maxTreeDist,
      coastPoints,
      ponds,
      brookPoints,
      bridge,
      lanternPos,
      easterEggs,
      steppingStones,
      decor,
      mistClouds
    };
  }

  Grove.ForestLayout = {
    computeForestLayout
  };
})();
