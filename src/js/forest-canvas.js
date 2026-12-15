(function () {
  const Grove = (window.Grove = window.Grove || {});

  const ISO_X = 56;
  const ISO_Y = 28;

  const ATMOSPHERES = {
    dawn: {
      label: '晨曦',
      skyTop: '#c4d8e6',
      skyMid: '#f2dfd3',
      skyBottom: '#fae8d4',
      grassTop: '#9fc686',
      grassBottom: '#78a86a',
      grassPatch: 'rgba(232, 244, 198, 0.16)',
      rimColor: '#6f9c61',
      cliffLight: '#b38b6b',
      cliffDark: '#87644b',
      waterMain: '#84c2c7',
      waterRim: '#b8e0dd',
      shadowColor: 'rgba(54, 78, 52, 0.24)',
      ambientTint: 'rgba(255, 224, 185, 0.12)',
      mistRgb: '248, 235, 220',
      mistVeilAlpha: 0.42,
      mistCloudAlpha: 0.52,
      isNight: false,
      tagGlow: 0.35
    },
    day: {
      label: '晴昼',
      skyTop: '#c5e2e8',
      skyMid: '#e3f0e5',
      skyBottom: '#f2f0e1',
      grassTop: '#9ac87f',
      grassBottom: '#6ea263',
      grassPatch: 'rgba(182, 223, 145, 0.16)',
      rimColor: '#5e9156',
      cliffLight: '#aa8362',
      cliffDark: '#7c5c43',
      waterMain: '#6eb9c7',
      waterRim: '#a9dfe3',
      shadowColor: 'rgba(42, 74, 43, 0.25)',
      ambientTint: 'rgba(255, 252, 232, 0.05)',
      mistRgb: '238, 247, 240',
      mistVeilAlpha: 0.44,
      mistCloudAlpha: 0.56,
      isNight: false,
      tagGlow: 0.12
    },
    dusk: {
      label: '暖昏',
      skyTop: '#56648b',
      skyMid: '#c48378',
      skyBottom: '#f2c091',
      grassTop: '#8aa46b',
      grassBottom: '#5e7e52',
      grassPatch: 'rgba(235, 186, 128, 0.12)',
      rimColor: '#506f48',
      cliffLight: '#966d56',
      cliffDark: '#69493b',
      waterMain: '#7b99a8',
      waterRim: '#e0b394',
      shadowColor: 'rgba(47, 41, 56, 0.32)',
      ambientTint: 'rgba(246, 152, 92, 0.16)',
      mistRgb: '236, 206, 188',
      mistVeilAlpha: 0.38,
      mistCloudAlpha: 0.46,
      isNight: false,
      tagGlow: 0.78
    },
    night: {
      label: '星夜',
      skyTop: '#162135',
      skyMid: '#22354f',
      skyBottom: '#2d475c',
      grassTop: '#4e7562',
      grassBottom: '#35564b',
      grassPatch: 'rgba(116, 168, 145, 0.16)',
      rimColor: '#2d4b42',
      cliffLight: '#5a4e4e',
      cliffDark: '#3c3439',
      waterMain: '#386278',
      waterRim: '#6c9cb0',
      shadowColor: 'rgba(12, 20, 30, 0.42)',
      ambientTint: 'rgba(46, 78, 122, 0.22)',
      mistRgb: '34, 54, 76',
      mistCloudRgb: '112, 148, 178',
      mistVeilAlpha: 0.52,
      mistCloudAlpha: 0.26,
      isNight: true,
      tagGlow: 1.0
    }
  };

  function worldToIso(wx, wy) {
    return {
      x: (wx - wy) * ISO_X,
      y: (wx + wy) * ISO_Y
    };
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function truncateNote(str, maxLen) {
    const clean = (str || '').replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return clean.slice(0, maxLen) + '…';
  }

  class ForestCanvasRenderer {
    constructor(canvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.callbacks = callbacks || {};

      this.layout = Grove.ForestLayout.computeForestLayout([], []);
      this.atmosphereKey = 'day';
      this.width = 800;
      this.height = 600;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Camera in ISO space
      this.camX = 0;
      this.camY = 0;
      this.zoom = 1.05;
      this.targetCamX = 0;
      this.targetCamY = 0;
      this.targetZoom = 1.05;

      // Interactive & highlight state
      this.selectedId = null;
      this.hoveredId = null;
      this.highlightDate = null;
      this.highlightMonth = null;
      this.strollMode = false;
      this.strollFocusId = null;

      // Animations: map of entryId -> startTimeMs
      this.birthAnimations = new Map();
      this.burstParticles = [];
      this.ambientStars = this._makeStars();
      this.ambientFireflies = this._makeFireflies();
      this._mistSpriteCache = {};

      // Hitboxes rebuilt each frame for crisp clicking/hovering
      this.hitTargets = [];

      // Pointer drag & pinch zoom state
      this.pointers = new Map();
      this.isDragging = false;
      this.dragMoved = false;
      this.lastDragX = 0;
      this.lastDragY = 0;
      this.lastPinchDist = 0;

      this._rafId = null;
      this._bindEvents();
      this.resize();
      this._startLoop();
    }

    _makeStars() {
      const arr = [];
      for (let i = 0; i < 65; i++) {
        arr.push({
          x: (Math.sin(i * 78.233) * 0.5 + 0.5),
          y: (Math.cos(i * 45.164) * 0.5 + 0.5) * 0.62,
          r: 0.7 + (i % 3) * 0.55,
          phase: i * 1.37
        });
      }
      return arr;
    }

    _makeFireflies() {
      const arr = [];
      for (let i = 0; i < 18; i++) {
        arr.push({
          ang: i * 2.1,
          rad: 1.1 + (i % 7) * 0.72,
          speed: 0.25 + (i % 4) * 0.11,
          phase: i * 1.7
        });
      }
      return arr;
    }

    setAtmosphere(key) {
      this.atmosphereKey = ATMOSPHERES[key] ? key : 'day';
    }

    setData(entries, habits, options) {
      const opts = options || {};
      this.layout = Grove.ForestLayout.computeForestLayout(entries, habits);
      if (opts.animateEntryId) {
        this.triggerPlantAnimation(opts.animateEntryId);
      }
      if (opts.fitExplored) {
        this.fitToExplored(true);
      } else if (opts.fitView) {
        this.fitToForest(true);
      }
    }

    triggerPlantAnimation(entryId) {
      const node = this.layout.nodes.find((n) => n.id === entryId);
      if (!node) return;
      this.birthAnimations.set(entryId, performance.now());
      this.focusNode(node, Math.max(this.targetZoom, 1.12));

      // Spawn joyful golden/petal burst particles at tree base
      const spec = Grove.Models.SPECIES_CATALOG[node.entry.speciesSnapshot] || Grove.Models.SPECIES_CATALOG.oak;
      const iso = worldToIso(node.wx, node.wy);
      const count = node.entry.status === 'sprout' ? 10 : 18;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
        const speed = 24 + Math.random() * 44;
        this.burstParticles.push({
          x: iso.x,
          y: iso.y - 10,
          vx: Math.cos(ang) * speed,
          vy: -36 - Math.random() * 52,
          life: 0,
          maxLife: 0.75 + Math.random() * 0.45,
          color: node.entry.status === 'sprout' ? '#9be07c' : (spec.particle || '#f5d473'),
          size: 2.5 + Math.random() * 2.5
        });
      }
    }

    focusNode(node, desiredZoom) {
      if (!node) return;
      const iso = worldToIso(node.wx, node.wy);
      this.targetCamX = iso.x;
      this.targetCamY = iso.y - 18;
      if (desiredZoom) {
        this.targetZoom = Math.max(0.42, Math.min(2.3, desiredZoom));
      }
    }

    focusEntryById(entryId, desiredZoom) {
      const node = this.layout.nodes.find((n) => n.id === entryId);
      if (node) {
        this.selectedId = entryId;
        this.focusNode(node, desiredZoom || Math.max(this.targetZoom, 1.15));
        return node;
      }
      return null;
    }

    focusDate(dateStr) {
      const dayNodes = this.layout.nodes.filter((n) => n.entry.date === dateStr);
      this.highlightDate = dateStr;
      if (dayNodes.length) {
        let sx = 0, sy = 0;
        dayNodes.forEach((n) => {
          const iso = worldToIso(n.wx, n.wy);
          sx += iso.x;
          sy += iso.y;
        });
        this.targetCamX = sx / dayNodes.length;
        this.targetCamY = sy / dayNodes.length - 12;
        this.targetZoom = Math.max(0.95, Math.min(1.45, this.targetZoom));
        return true;
      }
      this.targetCamX = 0;
      this.targetCamY = 0;
      return false;
    }

    setHighlightMonth(monthKey) {
      this.highlightMonth = monthKey || null;
      this.highlightDate = null;
      if (monthKey) {
        const mNodes = this.layout.nodes.filter((n) => n.entry.date.startsWith(monthKey));
        if (mNodes.length) {
          let sx = 0, sy = 0;
          mNodes.forEach((n) => {
            const iso = worldToIso(n.wx, n.wy);
            sx += iso.x;
            sy += iso.y;
          });
          this.targetCamX = sx / mNodes.length;
          this.targetCamY = sy / mNodes.length;
        }
      }
    }

    setStrollMode(enabled, focusId) {
      this.strollMode = !!enabled;
      this.strollFocusId = focusId || null;
      if (enabled && focusId) {
        const node = this.layout.nodes.find((n) => n.id === focusId);
        if (node) this.focusNode(node, 1.25);
      }
    }

    _getFullIslandBounds() {
      const pts = (this.layout.coastPoints || []).map((p) => worldToIso(p.wx, p.wy));
      let minX = -600, maxX = 600, minY = -360, maxY = 360;
      if (pts.length) {
        minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity;
        for (const p of pts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        minY -= 72;
        maxY += 48;
      }
      return { minX, maxX, minY, maxY };
    }

    _getFullIslandZoom() {
      const b = this._getFullIslandBounds();
      const spanX = Math.max(260, b.maxX - b.minX);
      const spanY = Math.max(200, b.maxY - b.minY);
      const horizFill = this.width < 520 ? 0.80 : 0.82;
      const zx = (this.width * horizFill) / spanX;
      const zy = (this.height * 0.72) / spanY;
      return Math.max(0.22, Math.min(1.15, Math.min(zx, zy)));
    }

    /**
     * Dynamic minimum zoom floor so the grand island always stays majestic and
     * never shrinks into a tiny green dot when zooming out.
     */
    _getMinZoom() {
      return Math.max(0.2, this._getFullIslandZoom() * 0.90);
    }

    _clampZoom(z) {
      return Math.max(this._getMinZoom(), Math.min(2.35, z));
    }

    /**
     * Default opening view: warmly frames your cleared woodland heart plus the
     * surrounding soft ring of morning mist (auto-widens as your forest grows).
     */
    fitToExplored(instant) {
      const cr = this.layout.clearedRadius || 2.8;
      const ir = this.layout.islandRadius || 10.6;
      const focusR = Math.min(ir, Math.max(3.85, cr + 1.35));
      const spanX = focusR * ISO_X * 2.15;
      const spanY = focusR * ISO_Y * 2.35 + 100;
      const horizFill = this.width < 520 ? 0.88 : 0.86;
      const zx = (this.width * horizFill) / spanX;
      const zy = (this.height * 0.76) / spanY;
      const bestZoom = this._clampZoom(Math.min(1.18, Math.min(zx, zy)));

      this.targetCamX = 0;
      this.targetCamY = -12;
      this.targetZoom = bestZoom;
      if (instant) {
        this.camX = this.targetCamX;
        this.camY = this.targetCamY;
        this.zoom = this.targetZoom;
      }
    }

    fitToForest(instant) {
      const b = this._getFullIslandBounds();
      const bestZoom = this._getFullIslandZoom();

      this.targetCamX = (b.minX + b.maxX) / 2;
      this.targetCamY = (b.minY + b.maxY) / 2;
      this.targetZoom = bestZoom;
      if (instant) {
        this.camX = this.targetCamX;
        this.camY = this.targetCamY;
        this.zoom = this.targetZoom;
      }
    }

    zoomBy(factor) {
      this.targetZoom = this._clampZoom(this.targetZoom * factor);
    }

    resize() {
      const rect = this.canvas.parentElement ? this.canvas.parentElement.getBoundingClientRect() : this.canvas.getBoundingClientRect();
      this.width = Math.max(240, Math.floor(rect.width));
      this.height = Math.max(220, Math.floor(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
    }

    _bindEvents() {
      const el = this.canvas;

      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.pointers.size === 1) {
          this.isDragging = true;
          this.dragMoved = false;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
        } else if (this.pointers.size === 2) {
          const pts = Array.from(this.pointers.values());
          this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      });

      el.addEventListener('pointermove', (e) => {
        if (this.pointers.has(e.pointerId)) {
          this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (this.pointers.size === 2) {
          const pts = Array.from(this.pointers.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.lastPinchDist > 0) {
            const scale = dist / this.lastPinchDist;
            this.targetZoom = this._clampZoom(this.targetZoom * scale);
            this.zoom = this.targetZoom;
          }
          this.lastPinchDist = dist;
          this.dragMoved = true;
          return;
        }

        if (this.isDragging) {
          const dx = e.clientX - this.lastDragX;
          const dy = e.clientY - this.lastDragY;
          if (Math.hypot(dx, dy) > 3) this.dragMoved = true;
          this.targetCamX -= dx / this.zoom;
          this.targetCamY -= dy / this.zoom;
          this.camX = this.targetCamX;
          this.camY = this.targetCamY;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          return;
        }

        // Hover hit-testing
        const rect = el.getBoundingClientRect();
        const hit = this._hitTest(e.clientX - rect.left, e.clientY - rect.top);
        const newHover = hit ? hit.id : null;
        if (newHover !== this.hoveredId) {
          this.hoveredId = newHover;
          el.style.cursor = newHover ? 'pointer' : 'grab';
          if (this.callbacks.onHoverNode) {
            this.callbacks.onHoverNode(hit || null, e.clientX - rect.left, e.clientY - rect.top);
          }
        } else if (hit && this.callbacks.onHoverNode) {
          this.callbacks.onHoverNode(hit, e.clientX - rect.left, e.clientY - rect.top);
        }
      });

      const endPointer = (e) => {
        const wasDragging = this.isDragging;
        const moved = this.dragMoved;
        this.pointers.delete(e.pointerId);
        if (this.pointers.size === 0) {
          this.isDragging = false;
          this.lastPinchDist = 0;
          if (wasDragging && !moved) {
            const rect = el.getBoundingClientRect();
            const hit = this._hitTest(e.clientX - rect.left, e.clientY - rect.top);
            this.selectedId = hit ? hit.id : null;
            if (this.callbacks.onSelectNode) {
              this.callbacks.onSelectNode(hit || null);
            }
          }
        }
      };

      el.addEventListener('pointerup', endPointer);
      el.addEventListener('pointercancel', endPointer);
      el.addEventListener('pointerleave', () => {
        if (!this.isDragging && this.hoveredId) {
          this.hoveredId = null;
          if (this.callbacks.onHoverNode) this.callbacks.onHoverNode(null, 0, 0);
        }
      });

      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const rect = el.getBoundingClientRect();
        const mx = e.clientX - rect.left - this.width / 2;
        const my = e.clientY - rect.top - this.height / 2;

        const oldZoom = this.targetZoom;
        const nextZoom = this._clampZoom(oldZoom * factor);
        const ratio = 1 - oldZoom / nextZoom;
        this.targetCamX += (mx / oldZoom) * ratio * 0.55;
        this.targetCamY += (my / oldZoom) * ratio * 0.55;
        this.targetZoom = nextZoom;
      }, { passive: false });

      window.addEventListener('resize', () => this.resize());
    }

    _hitTest(sx, sy) {
      // Test in reverse painter order (front-most tree first)
      for (let i = this.hitTargets.length - 1; i >= 0; i--) {
        const t = this.hitTargets[i];
        if (sx >= t.x1 && sx <= t.x2 && sy >= t.y1 && sy <= t.y2) {
          return t.node;
        }
      }
      return null;
    }

    _startLoop() {
      let lastTs = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, (now - lastTs) / 1000);
        lastTs = now;

        // Smooth camera interpolation
        const ease = 1 - Math.pow(0.0012, dt);
        this.camX += (this.targetCamX - this.camX) * ease;
        this.camY += (this.targetCamY - this.camY) * ease;
        this.zoom += (this.targetZoom - this.zoom) * ease;

        // Update burst particles
        for (let i = this.burstParticles.length - 1; i >= 0; i--) {
          const p = this.burstParticles[i];
          p.life += dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 95 * dt;
          if (p.life >= p.maxLife) this.burstParticles.splice(i, 1);
        }

        this.renderScene(this.ctx, this.width, this.height, now, true);
        this._rafId = requestAnimationFrame(tick);
      };
      this._rafId = requestAnimationFrame(tick);
    }

    isoToScreen(isoX, isoY, w, h, camX, camY, zoom) {
      return {
        x: (isoX - camX) * zoom + w / 2,
        y: (isoY - camY) * zoom + h / 2
      };
    }

    renderScene(ctx, w, h, nowMs, recordHits, customCam) {
      const atm = ATMOSPHERES[this.atmosphereKey] || ATMOSPHERES.day;
      const t = nowMs / 1000;
      const camX = customCam ? customCam.camX : this.camX;
      const camY = customCam ? customCam.camY : this.camY;
      const zoom = customCam ? customCam.zoom : this.zoom;

      ctx.save();
      if (recordHits) {
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.hitTargets = [];
      }

      // 1. Sky backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, atm.skyTop);
      skyGrad.addColorStop(0.58, atm.skyMid);
      skyGrad.addColorStop(1, atm.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle celestial details
      this._drawSkyAtmosphere(ctx, w, h, t, atm);

      // Transform into camera space
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-camX, -camY);

      // Compute visible ISO bounds for viewport culling
      const pad = 160 / zoom;
      const viewMinX = camX - (w / 2) / zoom - pad;
      const viewMaxX = camX + (w / 2) / zoom + pad;
      const viewMinY = camY - (h / 2) / zoom - pad;
      const viewMaxY = camY + (h / 2) / zoom + pad;

      // 2. Floating 2.5D isometric island base
      this._drawIslandPlatform(ctx, atm);

      // 3. Brook, ponds & stepping stones (ground level)
      this._drawBrook(ctx, t, atm);
      this._drawPonds(ctx, t, atm, viewMinX, viewMaxX, viewMinY, viewMaxY);
      this._drawSteppingStones(ctx, atm, viewMinX, viewMaxX, viewMinY, viewMaxY);

      // 4. Collect visible depth-sorted drawables (lantern + bridge + easterEggs + decor + trees)
      const drawables = [];

      if (this.layout.lanternPos) {
        const lp = this.layout.lanternPos;
        const lIso = worldToIso(lp.wx, lp.wy);
        if (lIso.x >= viewMinX && lIso.x <= viewMaxX && lIso.y >= viewMinY && lIso.y <= viewMaxY) {
          drawables.push({ type: 'lantern', depth: lp.wx + lp.wy, iso: lIso, data: lp });
        }
      }

      if (this.layout.bridge) {
        const br = this.layout.bridge;
        const bIso = worldToIso(br.wx, br.wy);
        if (bIso.x >= viewMinX && bIso.x <= viewMaxX && bIso.y >= viewMinY && bIso.y <= viewMaxY) {
          drawables.push({ type: 'bridge', depth: br.wx + br.wy, iso: bIso, data: br });
        }
      }

      for (const eg of (this.layout.easterEggs || [])) {
        const eIso = worldToIso(eg.wx, eg.wy);
        if (eIso.x >= viewMinX && eIso.x <= viewMaxX && eIso.y >= viewMinY && eIso.y <= viewMaxY) {
          drawables.push({ type: 'egg', depth: eg.wx + eg.wy, iso: eIso, data: eg });
        }
      }

      for (let i = 0; i < this.layout.decor.length; i++) {
        const d = this.layout.decor[i];
        const iso = worldToIso(d.wx, d.wy);
        if (iso.x < viewMinX || iso.x > viewMaxX || iso.y < viewMinY || iso.y > viewMaxY) continue;
        drawables.push({ type: 'decor', depth: d.depth, iso, data: d });
      }

      for (let i = 0; i < this.layout.nodes.length; i++) {
        const n = this.layout.nodes[i];
        const iso = worldToIso(n.wx, n.wy);
        if (iso.x < viewMinX || iso.x > viewMaxX || iso.y < viewMinY || iso.y > viewMaxY) continue;
        drawables.push({ type: 'tree', depth: n.depth, iso, data: n });
      }

      drawables.sort((a, b) => a.depth - b.depth);

      // 5. Render sorted decor, landmarks, easter eggs & trees
      const strollCallouts = [];

      for (let i = 0; i < drawables.length; i++) {
        const item = drawables[i];
        if (item.type === 'lantern') {
          this._drawCentralSanctuary(ctx, item.iso.x, item.iso.y, item.data.showRing, t, atm);
        } else if (item.type === 'bridge') {
          this._drawWoodenBridge(ctx, item.iso.x, item.iso.y, atm);
        } else if (item.type === 'egg') {
          if (item.data.kind === 'deer') {
            this._drawDeer(ctx, item.iso.x, item.iso.y, item.data, t, atm);
          } else if (item.data.kind === 'pavilion') {
            this._drawPavilion(ctx, item.iso.x, item.iso.y, t, atm);
          }
        } else if (item.type === 'decor') {
          this._drawDecor(ctx, item.iso.x, item.iso.y, item.data, t, atm);
        } else {
          const node = item.data;
          const entry = node.entry;
          const hasNote = !!(entry.note && entry.note.trim().length > 0);

          // Dimming logic for Memory Stroll / Month highlight
          let alpha = 1.0;
          if (this.strollMode && !hasNote) {
            alpha = 0.25;
          } else if (this.highlightMonth && !entry.date.startsWith(this.highlightMonth)) {
            alpha = 0.3;
          }

          // Birth spring animation
          let birthScale = 1.0;
          if (this.birthAnimations.has(node.id)) {
            const elapsed = (nowMs - this.birthAnimations.get(node.id)) / 720;
            if (elapsed >= 1) {
              this.birthAnimations.delete(node.id);
            } else {
              birthScale = Math.max(0.05, easeOutBack(elapsed));
            }
          }

          const isSelected = node.id === this.selectedId || (this.strollMode && node.id === this.strollFocusId);
          const isHovered = node.id === this.hoveredId;
          const isHighlightDate = this.highlightDate && entry.date === this.highlightDate;

          const bounds = this._drawTreeOrSprout(ctx, item.iso.x, item.iso.y, node, t, atm, {
            alpha,
            birthScale,
            isSelected,
            isHovered,
            isHighlightDate,
            zoom
          });

          if (recordHits) {
            const topLeft = this.isoToScreen(bounds.x1, bounds.y1, w, h, camX, camY, zoom);
            const botRight = this.isoToScreen(bounds.x2, bounds.y2, w, h, camX, camY, zoom);
            this.hitTargets.push({
              node,
              x1: topLeft.x,
              y1: topLeft.y,
              x2: botRight.x,
              y2: botRight.y
            });
          }

          if (this.strollMode && hasNote) {
            strollCallouts.push({
              node,
              isoX: item.iso.x,
              isoY: bounds.y1 - 8,
              focused: node.id === this.strollFocusId
            });
          }
        }
      }

      // 6. Soft drifting morning mist veiling unexplored outer meadow rings
      this._drawExplorerMist(ctx, t, atm, viewMinX, viewMaxX, viewMinY, viewMaxY);

      // 7. Gentle soaring forest birds gliding high above the grand island
      this._drawSoaringBirds(ctx, t, atm);

      // 8. Burst planting particles
      for (const p of this.burstParticles) {
        const fade = 1 - p.life / p.maxLife;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 9. Ambient night/dusk fireflies floating gently over the meadow
      if (atm.isNight || this.atmosphereKey === 'dusk') {
        this._drawAmbientFireflies(ctx, t, atm);
      }

      ctx.restore(); // exit camera transform

      // 8. Soft atmospheric glow tint
      ctx.fillStyle = atm.ambientTint;
      ctx.fillRect(0, 0, w, h);

      // 9. Memory Stroll floating wooden parchment callouts (drawn crisp in screen space!)
      if (this.strollMode && strollCallouts.length) {
        // Draw non-focused first, focused last on top
        strollCallouts.sort((a, b) => (a.focused ? 1 : 0) - (b.focused ? 1 : 0));
        for (const c of strollCallouts) {
          const sp = this.isoToScreen(c.isoX, c.isoY, w, h, camX, camY, zoom);
          if (sp.x < -80 || sp.x > w + 80 || sp.y < -40 || sp.y > h + 40) continue;
          this._drawMemoryCallout(ctx, sp.x, sp.y, c.node, c.focused, w, h);
        }
      }

      ctx.restore();
    }

    _drawSkyAtmosphere(ctx, w, h, t, atm) {
      if (atm.isNight) {
        // Twinkling stars
        for (const s of this.ambientStars) {
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.8 + s.phase));
          ctx.fillStyle = `rgba(255, 250, 230, ${tw.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        // Soft crescent moon
        const mx = w * 0.84;
        const my = h * 0.14;
        const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 58);
        glow.addColorStop(0, 'rgba(255, 244, 206, 0.38)');
        glow.addColorStop(1, 'rgba(255, 244, 206, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my, 58, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff5d6';
        ctx.beginPath();
        ctx.arc(mx, my, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = atm.skyTop;
        ctx.beginPath();
        ctx.arc(mx + 7, my - 4, 16, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Soft drifting clouds & gentle sun halo
        const sunX = this.atmosphereKey === 'dawn' ? w * 0.18 : (this.atmosphereKey === 'dusk' ? w * 0.82 : w * 0.8);
        const sunY = this.atmosphereKey === 'day' ? h * 0.14 : h * 0.22;
        const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
        sunGlow.addColorStop(0, this.atmosphereKey === 'dusk' ? 'rgba(255, 214, 152, 0.45)' : 'rgba(255, 252, 232, 0.42)');
        sunGlow.addColorStop(1, 'rgba(255, 250, 220, 0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = this.atmosphereKey === 'dusk' ? 'rgba(255, 226, 204, 0.24)' : 'rgba(255, 255, 255, 0.38)';
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 0.29 * w + t * (4 + i * 1.4)) % (w + 220)) - 110;
          const cy = h * (0.1 + (i % 3) * 0.08);
          ctx.beginPath();
          ctx.ellipse(cx, cy, 56 + i * 8, 16 + (i % 2) * 5, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + 26, cy - 6, 36, 13, 0, 0, Math.PI * 2);
          ctx.ellipse(cx - 24, cy + 2, 32, 11, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    _drawIslandPlatform(ctx, atm) {
      const pts = this.layout.coastPoints.map((p) => worldToIso(p.wx, p.wy));
      if (!pts.length) return;
      const cliffDepth = 34;

      // Soft floating drop shadow underneath island
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => {
        const y = p.y + cliffDepth + 24;
        if (i === 0) ctx.moveTo(p.x, y);
        else ctx.lineTo(p.x, y);
      });
      ctx.closePath();
      ctx.fillStyle = atm.isNight ? 'rgba(8, 14, 24, 0.35)' : 'rgba(72, 98, 86, 0.14)';
      ctx.fill();
      ctx.restore();

      // Extruded 3D earth cliff underside
      ctx.save();
      const cliffGrad = ctx.createLinearGradient(-this.layout.islandRadius * ISO_X, 0, this.layout.islandRadius * ISO_X, 0);
      cliffGrad.addColorStop(0, atm.cliffLight);
      cliffGrad.addColorStop(0.55, atm.cliffLight);
      cliffGrad.addColorStop(1, atm.cliffDark);

      // Lower silhouette shifted down
      ctx.beginPath();
      pts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y + cliffDepth);
        else ctx.lineTo(p.x, p.y + cliffDepth);
      });
      ctx.closePath();
      ctx.fillStyle = atm.cliffDark;
      ctx.fill();

      // Side vertical ribbon quads for clean bevel
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (a.y + b.y >= -40) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(b.x, b.y + cliffDepth);
          ctx.lineTo(a.x, a.y + cliffDepth);
          ctx.closePath();
          // Shade left-facing cliff brighter, right-facing darker
          ctx.fillStyle = (b.x - a.x) > 0 ? atm.cliffLight : atm.cliffDark;
          ctx.fill();
        }
      }

      // Grass rim bevel (4px overhang)
      ctx.beginPath();
      pts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y + 6);
        else ctx.lineTo(p.x, p.y + 6);
      });
      ctx.closePath();
      ctx.fillStyle = atm.rimColor;
      ctx.fill();

      // Top meadow grass surface
      const grassGrad = ctx.createLinearGradient(
        -this.layout.islandRadius * ISO_X * 0.7,
        -this.layout.islandRadius * ISO_Y,
        this.layout.islandRadius * ISO_X * 0.7,
        this.layout.islandRadius * ISO_Y
      );
      grassGrad.addColorStop(0, atm.grassTop);
      grassGrad.addColorStop(1, atm.grassBottom);

      ctx.beginPath();
      pts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = grassGrad;
      ctx.fill();

      // Clip interior subtle sunlit grass rings & meadow contours
      ctx.clip();
      const rings = Math.min(8, Math.ceil(this.layout.islandRadius / 2.2));
      for (let r = 1; r <= rings; r++) {
        const rad = r * 2.15;
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * ISO_X * 1.15, rad * ISO_Y * 1.15, 0, 0, Math.PI * 2);
        ctx.strokeStyle = atm.grassPatch;
        ctx.lineWidth = 14;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawBrook(ctx, t, atm) {
      const pts = (this.layout.brookPoints || []).map((p) => worldToIso(p.wx, p.wy));
      if (pts.length < 2) return;

      const traceCurve = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i].x + pts[i + 1].x) / 2;
          const yc = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft mossy bank
      traceCurve();
      ctx.strokeStyle = atm.rimColor;
      ctx.lineWidth = 28;
      ctx.stroke();

      // Shallow cerulean stream
      traceCurve();
      ctx.strokeStyle = atm.waterMain;
      ctx.lineWidth = 20;
      ctx.stroke();

      // Animated soft water current shimmer
      traceCurve();
      ctx.strokeStyle = atm.waterRim;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.52;
      ctx.setLineDash([12, 18]);
      ctx.lineDashOffset = -t * 14;
      ctx.stroke();

      ctx.restore();
    }

    _drawWoodenBridge(ctx, x, y, atm) {
      ctx.save();
      ctx.translate(x, y);

      // Soft water shadow underneath
      ctx.fillStyle = atm.shadowColor;
      ctx.beginPath();
      ctx.ellipse(2, 6, 22, 11, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Arched timber deck (angled gracefully across the brook)
      ctx.rotate(-0.32);
      ctx.fillStyle = atm.isNight ? '#6e5645' : '#b8885a';
      ctx.strokeStyle = atm.isNight ? '#4a382d' : '#7d5938';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-22, 2);
      ctx.quadraticCurveTo(0, -10, 22, 2);
      ctx.lineTo(22, 9);
      ctx.quadraticCurveTo(0, -2, -22, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Individual warm wood plank slats
      ctx.strokeStyle = atm.isNight ? 'rgba(40,28,22,0.45)' : 'rgba(116, 80, 48, 0.45)';
      ctx.lineWidth = 1;
      for (let i = -15; i <= 15; i += 6) {
        ctx.beginPath();
        ctx.moveTo(i, -3 + Math.abs(i) * 0.14);
        ctx.lineTo(i, 4 + Math.abs(i) * 0.14);
        ctx.stroke();
      }

      // Delicate wooden handrail posts & arch rail
      ctx.strokeStyle = atm.isNight ? '#7f6654' : '#9c6e44';
      ctx.lineWidth = 1.8;
      [-18, 0, 18].forEach((px) => {
        const base = -2 + Math.abs(px) * 0.16;
        ctx.beginPath();
        ctx.moveTo(px, base);
        ctx.lineTo(px, base - 9);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(-19, -9);
      ctx.quadraticCurveTo(0, -18, 19, -9);
      ctx.stroke();

      ctx.restore();
    }

    _drawDeer(ctx, x, y, eg, t, atm) {
      const s = eg.scale || 1;
      const graze = Math.max(0, Math.sin(t * 0.65 + eg.seed * 12)) * 0.6;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);

      // Ground shadow
      ctx.fillStyle = atm.shadowColor;
      ctx.beginPath();
      ctx.ellipse(2, 2, 12, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const coat = atm.isNight ? '#967658' : '#c8925e';
      const coatLight = atm.isNight ? '#b49474' : '#e2b788';
      const legCol = atm.isNight ? '#755a44' : '#9f6e44';

      // Slender legs
      ctx.strokeStyle = legCol;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, -7); ctx.lineTo(-7, 1);
      ctx.moveTo(-2, -6); ctx.lineTo(-2, 2);
      ctx.moveTo(4, -7); ctx.lineTo(5, 1);
      ctx.moveTo(7, -6); ctx.lineTo(8, 2);
      ctx.stroke();

      // Gentle rounded fawn body
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(0, -10, 10, 5.6, -0.06, 0, Math.PI * 2);
      ctx.fill();

      // Soft cream back spots & tail
      ctx.fillStyle = '#fff3de';
      ctx.beginPath();
      ctx.ellipse(-9.5, -11.5, 2.4, 1.8, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(-3, -12, 1.1, 0, Math.PI * 2);
      ctx.arc(0, -11, 1.0, 0, Math.PI * 2);
      ctx.arc(-5, -10.5, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Neck & gently bobbing head
      ctx.save();
      ctx.translate(7, -12);
      ctx.rotate(graze * 0.55);

      ctx.strokeStyle = coat;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(3, -8);
      ctx.stroke();

      ctx.fillStyle = coatLight;
      ctx.beginPath();
      ctx.ellipse(5, -9, 4.4, 3.0, 0.15, 0, Math.PI * 2);
      ctx.fill();

      // Cute ears
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(2.5, -12.5, 1.4, 3.0, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // Delicate antlers for adult deer
      if (eg.hasAntlers) {
        ctx.strokeStyle = atm.isNight ? '#826b59' : '#7b583d';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(3.5, -11.5);
        ctx.lineTo(4.5, -18);
        ctx.moveTo(4.2, -15);
        ctx.lineTo(7.2, -17);
        ctx.moveTo(4.0, -14.5);
        ctx.lineTo(1.5, -16.5);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore();
    }

    _drawPavilion(ctx, x, y, t, atm) {
      ctx.save();
      ctx.translate(x, y);

      // Soft ground shadow
      ctx.fillStyle = atm.shadowColor;
      ctx.beginPath();
      ctx.ellipse(6, 5, 32, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm stone hexagonal platform
      ctx.fillStyle = atm.isNight ? '#6e7b7c' : '#cfc7b4';
      ctx.beginPath();
      ctx.ellipse(0, 2, 26, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = atm.isNight ? '#818f90' : '#e3dccb';
      ctx.beginPath();
      ctx.ellipse(0, -1, 24, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm interior lantern glow at dusk/night
      if (atm.tagGlow > 0.25) {
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.1);
        const g = ctx.createRadialGradient(0, -22, 2, 0, -22, 42);
        g.addColorStop(0, `rgba(255, 224, 140, ${(0.65 * atm.tagGlow * pulse).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255, 210, 110, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -22, 42, 0, Math.PI * 2);
        ctx.fill();
      }

      // Four cedar timber columns
      ctx.strokeStyle = atm.isNight ? '#694e3f' : '#8d5f41';
      ctx.lineWidth = 3;
      [[-14, 1], [14, 1], [-10, -5], [10, -5]].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 24);
        ctx.stroke();
      });

      // Tiny hanging lantern under pavilion eaves
      ctx.fillStyle = atm.tagGlow > 0.25 ? '#ffe8a1' : '#f4dfb8';
      ctx.beginPath();
      ctx.arc(0, -22, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Graceful curved layered pavilion roof
      ctx.fillStyle = atm.isNight ? '#3d6157' : '#58856b';
      ctx.beginPath();
      ctx.moveTo(0, -49);
      ctx.quadraticCurveTo(16, -34, 30, -26);
      ctx.quadraticCurveTo(0, -18, -30, -26);
      ctx.quadraticCurveTo(-16, -34, 0, -49);
      ctx.closePath();
      ctx.fill();

      // Sunlit left roof slope highlight
      ctx.fillStyle = atm.isNight ? '#4d776b' : '#73a485';
      ctx.beginPath();
      ctx.moveTo(0, -49);
      ctx.quadraticCurveTo(-15, -34, -29, -26);
      ctx.quadraticCurveTo(-8, -22, 0, -23);
      ctx.closePath();
      ctx.fill();

      // Decorative roof finial
      ctx.fillStyle = '#d9aa56';
      ctx.beginPath();
      ctx.arc(0, -51, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _getMistSprite(atmKey, atm) {
      if (this._mistSpriteCache[atmKey]) return this._mistSpriteCache[atmKey];
      const size = 160;
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const sctx = off.getContext('2d');
      const rgb = atm.mistCloudRgb || atm.mistRgb || '240, 248, 242';
      const maxA = atm.mistCloudAlpha || 0.5;
      const cx = size / 2;
      const g = sctx.createRadialGradient(cx, cx, 4, cx, cx, cx);
      g.addColorStop(0, `rgba(${rgb}, ${maxA})`);
      g.addColorStop(0.42, `rgba(${rgb}, ${(maxA * 0.52).toFixed(3)})`);
      g.addColorStop(0.75, `rgba(${rgb}, ${(maxA * 0.14).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, size, size);
      this._mistSpriteCache[atmKey] = off;
      return off;
    }

    _drawExplorerMist(ctx, t, atm, minX, maxX, minY, maxY) {
      const cr = this.layout.clearedRadius || 2.8;
      const ir = this.layout.islandRadius || 10.6;
      if (cr >= ir - 0.5) return;

      const pts = (this.layout.coastPoints || []).map((p) => worldToIso(p.wx, p.wy));
      if (!pts.length) return;

      const veilRgb = atm.mistRgb || '238, 247, 240';
      const veilA = atm.mistVeilAlpha || 0.44;
      const sprite = this._getMistSprite(this.atmosphereKey, atm);

      ctx.save();
      // Clip mist softly inside the grand island silhouette
      ctx.beginPath();
      pts.forEach((p, i) => {
        const y = p.y - 4;
        if (i === 0) ctx.moveTo(p.x, y);
        else ctx.lineTo(p.x, y);
      });
      ctx.closePath();
      ctx.clip();

      // Layer 1: Seamless RGB-matched isometric radial haze (zero bright halo artifacts!)
      ctx.save();
      ctx.scale(1, 0.5);
      const innerR = cr * ISO_X * 1.05;
      const outerR = ir * ISO_X * 1.48;
      const veil = ctx.createRadialGradient(0, 0, innerR, 0, 0, outerR);
      veil.addColorStop(0, `rgba(${veilRgb}, 0)`);
      veil.addColorStop(0.24, `rgba(${veilRgb}, ${(veilA * 0.55).toFixed(3)})`);
      veil.addColorStop(0.6, `rgba(${veilRgb}, ${veilA})`);
      veil.addColorStop(1, `rgba(${veilRgb}, ${veilA})`);
      ctx.fillStyle = veil;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Layer 2: Softly feathered drifting cloud-mist sprites blending seamlessly together
      const clouds = this.layout.mistClouds || [];
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        const iso = worldToIso(c.wx, c.wy);
        if (iso.x < minX - 180 || iso.x > maxX + 180 || iso.y < minY - 110 || iso.y > maxY + 110) continue;

        const driftX = Math.sin(t * c.driftSpeed + c.phase) * 16;
        const driftY = Math.cos(t * c.driftSpeed * 0.65 + c.phase) * 6;
        const rx = c.rx * 1.65;
        const ry = c.ry * 1.65;
        const cx = iso.x + driftX;
        const cy = iso.y - 10 + driftY;

        ctx.globalAlpha = Math.min(1, c.alpha * 1.45);
        ctx.drawImage(sprite, cx - rx, cy - ry, rx * 2, ry * 2);
      }

      ctx.restore();
    }

    _drawSoaringBirds(ctx, t, atm) {
      const birdCount = this.layout.nodes.length >= 16 ? 3 : 2;
      ctx.save();
      ctx.strokeStyle = atm.isNight ? 'rgba(220, 236, 245, 0.5)' : 'rgba(255, 253, 245, 0.88)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < birdCount; i++) {
        const ang = t * (0.14 + i * 0.03) + i * 2.15;
        const rad = 2.6 + i * 1.45;
        const wx = Math.cos(ang) * rad;
        const wy = Math.sin(ang) * rad;
        const iso = worldToIso(wx, wy);
        const bx = iso.x;
        const by = iso.y - 125 - i * 18 + Math.sin(t * 1.2 + i) * 6;
        const flap = Math.sin(t * 5.2 + i * 1.9) * 3.8;

        ctx.beginPath();
        ctx.moveTo(bx - 7, by + flap);
        ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
        ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawPonds(ctx, t, atm, minX, maxX, minY, maxY) {
      for (const p of this.layout.ponds) {
        const iso = worldToIso(p.wx, p.wy);
        if (iso.x < minX - 100 || iso.x > maxX + 100 || iso.y < minY - 60 || iso.y > maxY + 60) continue;

        const rx = p.rx * ISO_X * 0.85;
        const ry = p.ry * ISO_Y * 0.95;

        ctx.save();
        ctx.translate(iso.x, iso.y);

        // Soft sandy/mossy rim
        ctx.fillStyle = atm.rimColor;
        ctx.beginPath();
        ctx.ellipse(0, 2, rx + 5, ry + 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Water surface
        ctx.fillStyle = atm.waterMain;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Inner lighter water reflection
        ctx.fillStyle = atm.waterRim;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        ctx.ellipse(-rx * 0.14, -ry * 0.15, rx * 0.56, ry * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();

        // Animated water ripple ring
        const rip = (t * 0.45) % 1;
        ctx.globalAlpha = (1 - rip) * 0.4;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(rx * 0.12, ry * 0.05, rx * (0.15 + rip * 0.45), ry * (0.15 + rip * 0.45), 0, 0, Math.PI * 2);
        ctx.stroke();

        // Cute lily pad + pink lotus blossom
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = atm.isNight ? '#3f765a' : '#5ca365';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.34, ry * 0.18, 7.5, 4.4, 0.2, 0.25, Math.PI * 1.9);
        ctx.lineTo(-rx * 0.34, ry * 0.18);
        ctx.fill();

        if (p.hasLotus) {
          ctx.fillStyle = atm.isNight ? '#d89ab0' : '#f7b8cc';
          ctx.beginPath();
          ctx.arc(-rx * 0.34, ry * 0.12, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff3c4';
          ctx.beginPath();
          ctx.arc(-rx * 0.34, ry * 0.12, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }
    }

    _drawSteppingStones(ctx, atm, minX, maxX, minY, maxY) {
      ctx.save();
      ctx.fillStyle = atm.isNight ? '#7a8a88' : '#dcd3be';
      ctx.strokeStyle = atm.isNight ? 'rgba(30,45,45,0.4)' : 'rgba(130, 118, 96, 0.32)';
      ctx.lineWidth = 1;
      for (const s of this.layout.steppingStones) {
        const iso = worldToIso(s.wx, s.wy);
        if (iso.x < minX || iso.x > maxX || iso.y < minY || iso.y > maxY) continue;
        ctx.beginPath();
        ctx.ellipse(iso.x, iso.y, s.size * 38, s.size * 20, s.rot * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawCentralSanctuary(ctx, lx, ly, showRing, t, atm) {
      // Cozy warm stone ring (when island empty) & miniature stone garden lantern
      ctx.save();
      ctx.translate(lx, ly);
      if (showRing) {
        ctx.fillStyle = atm.isNight ? 'rgba(130, 152, 145, 0.28)' : 'rgba(235, 226, 204, 0.56)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 30, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = atm.isNight ? 'rgba(165, 190, 182, 0.26)' : 'rgba(178, 162, 134, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      const ox = 0, oy = -2;
      // Lantern warm glow at dusk/night
      if (atm.tagGlow > 0.3) {
        const g = ctx.createRadialGradient(ox, oy - 15, 2, ox, oy - 15, 36);
        const pulse = 0.85 + 0.15 * Math.sin(t * 2.4);
        g.addColorStop(0, `rgba(255, 224, 142, ${(0.58 * atm.tagGlow * pulse).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255, 210, 110, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy - 15, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shadow
      ctx.fillStyle = atm.shadowColor;
      ctx.beginPath();
      ctx.ellipse(ox + 4, oy + 2, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pedestal
      ctx.fillStyle = atm.isNight ? '#7c8a8d' : '#c6bfb0';
      ctx.fillRect(ox - 4, oy - 11, 8, 12);
      ctx.fillStyle = atm.isNight ? '#687679' : '#b2aa9a';
      ctx.beginPath();
      ctx.ellipse(ox, oy + 1, 7.5, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Light chamber
      ctx.fillStyle = atm.tagGlow > 0.3 ? '#ffe8a3' : '#ebe4d2';
      ctx.fillRect(ox - 4.5, oy - 18, 9, 7);

      // Curved stone roof
      ctx.fillStyle = atm.isNight ? '#6a7a7c' : '#a8a293';
      ctx.beginPath();
      ctx.moveTo(ox, oy - 26);
      ctx.lineTo(ox + 11, oy - 17);
      ctx.lineTo(ox - 11, oy - 17);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    _drawDecor(ctx, x, y, d, t, atm) {
      ctx.save();
      ctx.translate(x, y);
      const s = d.scale;
      if (d.kind === 'pebble') {
        ctx.fillStyle = atm.isNight ? '#687979' : '#beb7a4';
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5 * s, 2.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = atm.isNight ? '#7f9191' : '#d5cebc';
        ctx.beginPath();
        ctx.ellipse(-1.2 * s, -0.7 * s, 2.2 * s, 1.2 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'bush') {
        ctx.fillStyle = atm.shadowColor;
        ctx.beginPath();
        ctx.ellipse(2, 1.5, 7 * s, 3.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = atm.isNight ? '#3d6e58' : '#5f9a5b';
        ctx.beginPath();
        ctx.arc(-3 * s, -2 * s, 4.6 * s, 0, Math.PI * 2);
        ctx.arc(3 * s, -2.5 * s, 4.2 * s, 0, Math.PI * 2);
        ctx.arc(0, -4.8 * s, 4.8 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = atm.isNight ? '#4f866d' : '#7eb772';
        ctx.beginPath();
        ctx.arc(-1.2 * s, -5.5 * s, 2.6 * s, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'flower') {
        const sway = Math.sin(t * 1.9 + d.seed * 12) * 1.1;
        ctx.strokeStyle = atm.isNight ? '#3e7258' : '#588c52';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(sway, -5 * s);
        ctx.stroke();
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(sway, -5.5 * s, 2.1 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2b84b';
        ctx.beginPath();
        ctx.arc(sway, -5.5 * s, 0.85 * s, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Gentle grass tuft
        const sway = Math.sin(t * 1.6 + d.seed * 15) * 1.2;
        ctx.strokeStyle = atm.isNight ? '#45765e' : '#6ca35f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-2, 0);
        ctx.quadraticCurveTo(-3 + sway, -4 * s, -4 + sway, -6 * s);
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(sway, -5 * s, 1 + sway, -7 * s);
        ctx.moveTo(2, 0);
        ctx.quadraticCurveTo(3 + sway, -3.5 * s, 4.5 + sway, -5 * s);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawTreeOrSprout(ctx, x, y, node, t, atm, state) {
      const entry = node.entry;
      const isSprout = entry.status === 'sprout' || entry.growthLevel <= 0;
      const hasNote = !!(entry.note && entry.note.trim().length > 0);
      const seed = entry.seed || 0.5;
      const sway = Math.sin(t * (1.35 + seed * 0.5) + seed * 20) * 2.2;

      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = state.alpha;

      // Selection / hover / highlight-date ground halo
      if (state.isSelected || state.isHovered || state.isHighlightDate) {
        const ringR = isSprout ? 18 : 26;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 2, ringR, ringR * 0.52, 0, 0, Math.PI * 2);
        if (state.isSelected) {
          ctx.fillStyle = 'rgba(255, 232, 156, 0.34)';
          ctx.strokeStyle = '#f5ca5c';
          ctx.lineWidth = 2.2;
        } else if (state.isHighlightDate) {
          ctx.fillStyle = 'rgba(255, 244, 198, 0.24)';
          ctx.strokeStyle = 'rgba(255, 224, 130, 0.85)';
          ctx.lineWidth = 1.8;
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 1.6;
        }
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.scale(state.birthScale, state.birthScale);

      let topY = -56;
      let halfW = 24;
      let tagAnchor = { x: 16, y: -32 };

      if (isSprout) {
        this._drawSprout(ctx, sway, atm, t, seed);
        topY = -28;
        halfW = 16;
        if (hasNote) {
          this._drawSproutMarker(ctx, 13, -1, t, atm);
        }
      } else {
        const gl = Math.max(1.0, Math.min(2.35, entry.growthLevel || 1.15));
        const hScale = 0.74 + (gl - 1.0) * 0.56; // 0.74 (20m) -> ~1.48 (90m+)
        const wScale = 0.78 + (gl - 1.0) * 0.42;
        const specId = entry.speciesSnapshot || 'oak';
        const spec = Grove.Models.SPECIES_CATALOG[specId] || Grove.Models.SPECIES_CATALOG.oak;

        // Ground shadow
        ctx.fillStyle = atm.shadowColor;
        ctx.beginPath();
        ctx.ellipse(7 * wScale, 3, 21 * wScale, 9.5 * wScale, 0, 0, Math.PI * 2);
        ctx.fill();

        const geom = this._drawSpeciesTree(ctx, specId, spec, hScale, wScale, gl, sway, t, seed, atm);
        topY = geom.topY;
        halfW = geom.halfW;
        tagAnchor = geom.tagAnchor;

        if (hasNote) {
          this._drawHangingWishTag(ctx, tagAnchor.x, tagAnchor.y, t, seed, atm, state.isSelected);
        }
      }

      ctx.restore();

      return {
        x1: x - Math.max(22, halfW * 1.1),
        y1: y + topY - 8,
        x2: x + Math.max(22, halfW * 1.1),
        y2: y + 10
      };
    }

    _drawSprout(ctx, sway, atm, t, seed) {
      // Soft shadow & cozy soil mound
      ctx.fillStyle = atm.shadowColor;
      ctx.beginPath();
      ctx.ellipse(2, 2, 11, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = atm.isNight ? '#5c4b42' : '#856248';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stem
      ctx.strokeStyle = '#6ab45c';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.quadraticCurveTo(sway * 0.4, -10, sway * 0.7, -17);
      ctx.stroke();

      // Left curling baby leaf
      ctx.save();
      ctx.translate(sway * 0.6, -15);
      ctx.rotate(-0.55 + sway * 0.03);
      ctx.fillStyle = '#8ad16d';
      ctx.beginPath();
      ctx.ellipse(-6, -2, 7.5, 4.2, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b4e893';
      ctx.beginPath();
      ctx.ellipse(-6.5, -3.2, 4.2, 1.8, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Right curling baby leaf
      ctx.save();
      ctx.translate(sway * 0.65, -16);
      ctx.rotate(0.5 + sway * 0.03);
      ctx.fillStyle = '#79c45f';
      ctx.beginPath();
      ctx.ellipse(5.8, -1.5, 6.8, 3.8, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Sparkling morning dewdrop
      const gleam = 0.6 + 0.4 * Math.sin(t * 3 + seed * 10);
      ctx.fillStyle = `rgba(255, 255, 255, ${gleam.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sway * 0.6 - 5, -18.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawSproutMarker(ctx, x, y, t, atm) {
      ctx.save();
      ctx.translate(x, y);
      if (atm.tagGlow > 0.25) {
        const g = ctx.createRadialGradient(0, -12, 1, 0, -12, 18);
        g.addColorStop(0, `rgba(255, 224, 146, ${(0.55 * atm.tagGlow).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255, 224, 146, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -12, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#7c5838';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 1);
      ctx.lineTo(0, -11);
      ctx.stroke();

      ctx.fillStyle = '#f3ddb1';
      ctx.strokeStyle = '#8b623f';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-7, -18, 14, 9, 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#a07850';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-4, -14.5);
      ctx.lineTo(4, -14.5);
      ctx.moveTo(-3, -12);
      ctx.lineTo(3, -12);
      ctx.stroke();
      ctx.restore();
    }

    _drawHangingWishTag(ctx, x, y, t, seed, atm, isSelected) {
      const swing = Math.sin(t * 2.15 + seed * 19) * 0.14;
      ctx.save();
      ctx.translate(x, y);

      // Soft warm lantern halo (shines gently at dusk/night, subtle highlight by day)
      const glowStrength = isSelected ? 0.95 : atm.tagGlow;
      if (glowStrength > 0.15) {
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.6 + seed * 7);
        const r = isSelected ? 26 : 20;
        const g = ctx.createRadialGradient(0, 12, 1, 0, 12, r);
        g.addColorStop(0, `rgba(255, 222, 138, ${(0.62 * glowStrength * pulse).toFixed(2)})`);
        g.addColorStop(1, 'rgba(255, 212, 118, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 12, r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(swing);

      // Vermilion hanging thread
      ctx.strokeStyle = '#c85a48';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 7.5);
      ctx.stroke();

      // Warm cedar wooden wish plaque
      ctx.fillStyle = '#f5dfb2';
      ctx.strokeStyle = '#92673f';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(-4.8, 7.5);
      ctx.lineTo(0, 5.2);
      ctx.lineTo(4.8, 7.5);
      ctx.lineTo(4.8, 20);
      ctx.lineTo(-4.8, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny vertical brush calligraphy lines
      ctx.strokeStyle = '#8b6340';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, 9.5);
      ctx.lineTo(0, 17.2);
      ctx.moveTo(-2.2, 11);
      ctx.lineTo(-2.2, 15.5);
      ctx.stroke();

      // Tiny silk knot at top
      ctx.fillStyle = '#d15a47';
      ctx.beginPath();
      ctx.arc(0, 6.2, 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawSpeciesTree(ctx, specId, spec, hScale, wScale, gl, sway, t, seed, atm) {
      if (specId === 'pine' || specId === 'cedar') {
        return this._drawConifer(ctx, spec, hScale, wScale, gl, sway, specId === 'cedar');
      }
      if (specId === 'bamboo') {
        return this._drawBamboo(ctx, spec, hScale, wScale, gl, sway, t, seed, atm);
      }
      if (specId === 'ginkgo') {
        return this._drawGinkgo(ctx, spec, hScale, wScale, gl, sway, t, seed);
      }
      if (specId === 'sakura') {
        return this._drawSakura(ctx, spec, hScale, wScale, gl, sway, t, seed);
      }
      if (specId === 'maple') {
        return this._drawMaple(ctx, spec, hScale, wScale, gl, sway, t, seed);
      }
      if (specId === 'orange') {
        return this._drawBroadleaf(ctx, spec, hScale, wScale, gl, sway, true);
      }
      // Default oak
      return this._drawBroadleaf(ctx, spec, hScale, wScale, gl, sway, false);
    }

    _drawTrunk(ctx, trunkColor, height, baseW, topW, lean) {
      ctx.fillStyle = trunkColor;
      ctx.beginPath();
      ctx.moveTo(-baseW, 2);
      ctx.quadraticCurveTo(-baseW * 0.7 + lean * 0.3, -height * 0.48, -topW + lean, -height);
      ctx.lineTo(topW + lean, -height);
      ctx.quadraticCurveTo(baseW * 0.7 + lean * 0.3, -height * 0.48, baseW, 2);
      ctx.closePath();
      ctx.fill();

      // Subtle sunlit bark edge
      ctx.fillStyle = 'rgba(255, 240, 215, 0.16)';
      ctx.beginPath();
      ctx.moveTo(-baseW * 0.85, 1);
      ctx.lineTo(-topW * 0.8 + lean, -height);
      ctx.lineTo(-topW * 0.15 + lean, -height);
      ctx.lineTo(-baseW * 0.2, 1);
      ctx.closePath();
      ctx.fill();
    }

    _drawConifer(ctx, spec, hScale, wScale, gl, sway, isCedar) {
      const trunkH = 19 * hScale;
      this._drawTrunk(ctx, spec.trunk, trunkH, 4.4 * wScale, 2.4 * wScale, sway * 0.15);

      const tiers = gl >= 1.8 ? 5 : (gl >= 1.38 ? 4 : 3);
      const totalH = (isCedar ? 66 : 60) * hScale;
      const baseY = -trunkH + 4;
      const maxW = (isCedar ? 24 : 26) * wScale;

      for (let i = 0; i < tiers; i++) {
        const frac = i / tiers;
        const tierBottom = baseY - frac * (totalH * 0.74);
        const tierTop = tierBottom - (totalH / tiers) * 1.48;
        const tw = maxW * (1 - frac * 0.62);
        const sOff = sway * (0.25 + frac * 0.75);

        // Dark shadow half (right)
        ctx.fillStyle = spec.canopyDark;
        ctx.beginPath();
        ctx.moveTo(sOff, tierTop);
        ctx.lineTo(tw + sOff * 0.5, tierBottom);
        ctx.lineTo(sOff * 0.3, tierBottom + 4.5);
        ctx.closePath();
        ctx.fill();

        // Main lit half (left)
        ctx.fillStyle = i === tiers - 1 ? spec.canopyLight : spec.canopyMain;
        ctx.beginPath();
        ctx.moveTo(sOff, tierTop);
        ctx.lineTo(-tw + sOff * 0.5, tierBottom);
        ctx.lineTo(sOff * 0.3, tierBottom + 4.5);
        ctx.closePath();
        ctx.fill();

        // Crisp highlight facet
        ctx.fillStyle = spec.canopyLight;
        ctx.globalAlpha *= 0.65;
        ctx.beginPath();
        ctx.moveTo(sOff, tierTop);
        ctx.lineTo(-tw * 0.52 + sOff * 0.5, tierBottom + 1);
        ctx.lineTo(sOff * 0.3, tierBottom + 4.2);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha /= 0.65;
      }

      return {
        topY: baseY - totalH - 6,
        halfW: maxW,
        tagAnchor: { x: maxW * 0.72 + sway * 0.35, y: baseY - 2 }
      };
    }

    _drawGinkgo(ctx, spec, hScale, wScale, gl, sway, t, seed) {
      const trunkH = 34 * hScale;
      this._drawTrunk(ctx, spec.trunk, trunkH, 4.6 * wScale, 2.3 * wScale, sway * 0.25);

      // Forked delicate branches
      ctx.strokeStyle = spec.trunk;
      ctx.lineWidth = 2.4 * wScale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sway * 0.2, -trunkH * 0.8);
      ctx.lineTo(-12 * wScale + sway * 0.5, -trunkH - 8 * hScale);
      ctx.moveTo(sway * 0.2, -trunkH * 0.84);
      ctx.lineTo(13 * wScale + sway * 0.5, -trunkH - 7 * hScale);
      ctx.stroke();

      const cy = -trunkH - 12 * hScale;
      const r = 20 * wScale;

      // Layered golden cloud foliage
      const puffs = [
        { dx: -13 * wScale, dy: 5 * hScale, rad: r * 0.68, col: spec.canopyDark },
        { dx: 14 * wScale, dy: 4 * hScale, rad: r * 0.66, col: spec.canopyDark },
        { dx: 0, dy: 2, rad: r * 0.92, col: spec.canopyMain },
        { dx: -10 * wScale, dy: -5 * hScale, rad: r * 0.72, col: spec.canopyMain },
        { dx: 10 * wScale, dy: -6 * hScale, rad: r * 0.68, col: spec.canopyMain },
        { dx: -2 * wScale, dy: -13 * hScale, rad: r * 0.76, col: spec.canopyLight }
      ];
      if (gl >= 1.55) {
        puffs.push({ dx: 0, dy: -21 * hScale, rad: r * 0.58, col: spec.canopyLight });
      }

      for (const pf of puffs) {
        ctx.fillStyle = pf.col;
        ctx.beginPath();
        ctx.arc(pf.dx + sway * 0.65, cy + pf.dy, pf.rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gently drifting golden leaf for mature ginkgo
      if (gl >= 1.35) {
        const lp = (t * 0.35 + seed) % 1;
        const lx = Math.sin(lp * 7 + seed * 10) * 14 * wScale + 8;
        const ly = cy + lp * (trunkH + 14);
        ctx.fillStyle = spec.particle;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 3, 1.8, lp * 4, 0, Math.PI * 2);
        ctx.fill();
      }

      return {
        topY: cy - r * (gl >= 1.55 ? 1.55 : 1.25),
        halfW: 25 * wScale,
        tagAnchor: { x: 16 * wScale + sway * 0.5, y: cy + 12 * hScale }
      };
    }

    _drawBroadleaf(ctx, spec, hScale, wScale, gl, sway, hasOranges) {
      const trunkH = 30 * hScale;
      this._drawTrunk(ctx, spec.trunk, trunkH, 5.8 * wScale, 3.2 * wScale, sway * 0.2);

      const cy = -trunkH - 12 * hScale;
      const r = 22 * wScale;

      const puffs = [
        { dx: 12 * wScale, dy: 6 * hScale, rad: r * 0.72, col: spec.canopyDark },
        { dx: -13 * wScale, dy: 6 * hScale, rad: r * 0.7, col: spec.canopyDark },
        { dx: 0, dy: 4, rad: r * 0.94, col: spec.canopyMain },
        { dx: -12 * wScale, dy: -4 * hScale, rad: r * 0.76, col: spec.canopyMain },
        { dx: 11 * wScale, dy: -5 * hScale, rad: r * 0.74, col: spec.canopyMain },
        { dx: -3 * wScale, dy: -13 * hScale, rad: r * 0.8, col: spec.canopyLight }
      ];
      if (gl >= 1.6) {
        puffs.push({ dx: 6 * wScale, dy: -18 * hScale, rad: r * 0.58, col: spec.canopyLight });
      }

      for (const pf of puffs) {
        ctx.fillStyle = pf.col;
        ctx.beginPath();
        ctx.arc(pf.dx + sway * 0.55, cy + pf.dy, pf.rad, 0, Math.PI * 2);
        ctx.fill();
      }

      if (hasOranges) {
        const fruitSpots = [
          [-11, 2], [9, 3], [-4, -10], [8, -8], [0, 6]
        ];
        const count = gl >= 1.6 ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const [fx, fy] = fruitSpots[i];
          ctx.fillStyle = spec.fruit || '#f29530';
          ctx.beginPath();
          ctx.arc(fx * wScale + sway * 0.55, cy + fy * hScale, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffe39f';
          ctx.beginPath();
          ctx.arc(fx * wScale + sway * 0.55 - 1, cy + fy * hScale - 1, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      return {
        topY: cy - r * 1.45,
        halfW: 27 * wScale,
        tagAnchor: { x: 18 * wScale + sway * 0.45, y: cy + 12 * hScale }
      };
    }

    _drawMaple(ctx, spec, hScale, wScale, gl, sway, t, seed) {
      const trunkH = 31 * hScale;
      this._drawTrunk(ctx, spec.trunk, trunkH, 4.8 * wScale, 2.5 * wScale, sway * 0.28);

      const cy = -trunkH - 10 * hScale;
      const r = 19 * wScale;

      // Sculpted layered autumn foliage tiers
      const layers = [
        { dx: -14 * wScale, dy: 6 * hScale, rx: r * 0.85, ry: r * 0.58, col: spec.canopyDark },
        { dx: 14 * wScale, dy: 5 * hScale, rx: r * 0.82, ry: r * 0.56, col: spec.canopyDark },
        { dx: 0, dy: 0, rx: r * 1.05, ry: r * 0.72, col: spec.canopyMain },
        { dx: -9 * wScale, dy: -9 * hScale, rx: r * 0.78, ry: r * 0.56, col: spec.canopyMain },
        { dx: 10 * wScale, dy: -8 * hScale, rx: r * 0.75, ry: r * 0.54, col: spec.canopyLight },
        { dx: -1 * wScale, dy: -16 * hScale, rx: r * 0.76, ry: r * 0.54, col: spec.canopyLight }
      ];

      for (const l of layers) {
        ctx.fillStyle = l.col;
        ctx.beginPath();
        ctx.ellipse(l.dx + sway * 0.65, cy + l.dy, l.rx, l.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (gl >= 1.35) {
        const lp = (t * 0.4 + seed) % 1;
        ctx.fillStyle = spec.particle;
        ctx.beginPath();
        ctx.ellipse(Math.cos(lp * 6 + seed * 9) * 15 * wScale, cy + lp * (trunkH + 10), 2.8, 1.8, lp * 5, 0, Math.PI * 2);
        ctx.fill();
      }

      return {
        topY: cy - r * 1.4,
        halfW: 26 * wScale,
        tagAnchor: { x: 17 * wScale + sway * 0.5, y: cy + 10 * hScale }
      };
    }

    _drawSakura(ctx, spec, hScale, wScale, gl, sway, t, seed) {
      const trunkH = 31 * hScale;
      this._drawTrunk(ctx, spec.trunk, trunkH, 4.8 * wScale, 2.6 * wScale, sway * 0.25);

      ctx.strokeStyle = spec.trunk;
      ctx.lineWidth = 2.6 * wScale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sway * 0.2, -trunkH * 0.78);
      ctx.lineTo(-14 * wScale + sway * 0.45, -trunkH - 5 * hScale);
      ctx.moveTo(sway * 0.2, -trunkH * 0.85);
      ctx.lineTo(14 * wScale + sway * 0.45, -trunkH - 4 * hScale);
      ctx.stroke();

      const cy = -trunkH - 11 * hScale;
      const r = 20 * wScale;

      const puffs = [
        { dx: -14 * wScale, dy: 4 * hScale, rad: r * 0.72, col: spec.canopyDark },
        { dx: 14 * wScale, dy: 4 * hScale, rad: r * 0.7, col: spec.canopyDark },
        { dx: 0, dy: 2, rad: r * 0.92, col: spec.canopyMain },
        { dx: -11 * wScale, dy: -6 * hScale, rad: r * 0.72, col: spec.canopyMain },
        { dx: 11 * wScale, dy: -6 * hScale, rad: r * 0.7, col: spec.canopyMain },
        { dx: -2 * wScale, dy: -13 * hScale, rad: r * 0.76, col: spec.canopyLight },
        { dx: 6 * wScale, dy: -10 * hScale, rad: r * 0.54, col: '#fff5f7' }
      ];

      for (const pf of puffs) {
        ctx.fillStyle = pf.col;
        ctx.beginPath();
        ctx.arc(pf.dx + sway * 0.6, cy + pf.dy, pf.rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting soft sakura petals
      const petalCount = gl >= 1.55 ? 2 : 1;
      for (let i = 0; i < petalCount; i++) {
        const p = (t * 0.34 + seed + i * 0.5) % 1;
        const px = Math.sin(p * 6.5 + seed * 14 + i * 3) * 18 * wScale;
        const py = cy + 4 + p * (trunkH + 14);
        ctx.fillStyle = '#ffe5ec';
        ctx.beginPath();
        ctx.ellipse(px, py, 2.7, 1.5, p * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      return {
        topY: cy - r * 1.4,
        halfW: 26 * wScale,
        tagAnchor: { x: 17 * wScale + sway * 0.45, y: cy + 10 * hScale }
      };
    }

    _drawBamboo(ctx, spec, hScale, wScale, gl, sway, t, seed, atm) {
      // 2 -> 3 -> 5 slender segmented jade stalks depending on peace rating (3 -> 4 -> 5)
      const stalks = gl >= 1.9 ? [
        { dx: -10, h: 0.84, lean: -0.22 },
        { dx: -4, h: 1.05, lean: -0.06 },
        { dx: 2, h: 0.96, lean: 0.08 },
        { dx: 8, h: 0.78, lean: 0.24 },
        { dx: -1, h: 0.72, lean: -0.14 }
      ] : (gl >= 1.45 ? [
        { dx: -7, h: 0.9, lean: -0.16 },
        { dx: 0, h: 1.04, lean: 0.04 },
        { dx: 7, h: 0.82, lean: 0.18 }
      ] : [
        { dx: -4, h: 0.95, lean: -0.1 },
        { dx: 4, h: 0.84, lean: 0.12 }
      ]);

      const maxH = 66 * hScale;

      for (let i = 0; i < stalks.length; i++) {
        const st = stalks[i];
        const sh = maxH * st.h;
        const topX = st.dx * wScale + st.lean * 22 + sway * (0.65 + i * 0.08);
        const segs = 5;

        ctx.strokeStyle = i % 2 === 0 ? spec.trunk : spec.canopyMain;
        ctx.lineWidth = (3.4 - i * 0.2) * Math.min(1.15, wScale);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(st.dx * wScale, 2);
        ctx.quadraticCurveTo(st.dx * wScale + st.lean * 8, -sh * 0.5, topX, -sh);
        ctx.stroke();

        // Crisp bamboo nodes & delicate lancet leaf sprays
        for (let s = 1; s < segs; s++) {
          const frac = s / segs;
          const nx = st.dx * wScale * (1 - frac) + topX * frac;
          const ny = -sh * frac;
          ctx.strokeStyle = '#d3f0d9';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(nx - 2.3, ny);
          ctx.lineTo(nx + 2.3, ny);
          ctx.stroke();

          if (s >= 2) {
            const side = (s + i) % 2 === 0 ? 1 : -1;
            ctx.fillStyle = s >= 4 ? spec.canopyLight : spec.canopyMain;
            ctx.save();
            ctx.translate(nx, ny);
            ctx.rotate(side * 0.55 + sway * 0.025);
            ctx.beginPath();
            ctx.ellipse(side * 7, -1, 8.5, 2.3, side * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(side * 5.5, -4, 6.8, 1.9, -side * 0.22, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // Serene floating firefly glow around calm rating 4~5 bamboo
      if (gl >= 1.48) {
        const fx = Math.sin(t * 1.8 + seed * 12) * 16;
        const fy = -maxH * 0.62 + Math.cos(t * 2.3 + seed * 7) * 9;
        const glow = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, atm.isNight ? 13 : 8);
        glow.addColorStop(0, 'rgba(240, 255, 168, 0.92)');
        glow.addColorStop(1, 'rgba(240, 255, 168, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(fx, fy, atm.isNight ? 13 : 8, 0, Math.PI * 2);
        ctx.fill();
      }

      return {
        topY: -maxH - 8,
        halfW: 20 * wScale,
        tagAnchor: { x: 11 * wScale + sway * 0.45, y: -maxH * 0.52 }
      };
    }

    _drawAmbientFireflies(ctx, t, atm) {
      const rScale = Math.max(1, this.layout.islandRadius * 0.45);
      for (const f of this.ambientFireflies) {
        const ang = f.ang + t * f.speed * 0.35;
        const wx = Math.cos(ang) * f.rad * rScale;
        const wy = Math.sin(ang) * f.rad * rScale;
        const iso = worldToIso(wx, wy);
        const bob = Math.sin(t * 2.1 + f.phase) * 10 - 28;
        const glowAlpha = (atm.isNight ? 0.85 : 0.42) * (0.45 + 0.55 * Math.sin(t * 2.7 + f.phase));

        const g = ctx.createRadialGradient(iso.x, iso.y + bob, 0.5, iso.x, iso.y + bob, 11);
        g.addColorStop(0, `rgba(248, 255, 178, ${glowAlpha.toFixed(2)})`);
        g.addColorStop(1, 'rgba(248, 255, 178, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(iso.x, iso.y + bob, 11, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawMemoryCallout(ctx, sx, sy, node, focused, viewW, viewH) {
      const snippet = truncateNote(node.entry.note, focused ? 18 : 10);
      const dateShort = node.entry.date.slice(5).replace('-', '/');
      const label = `${dateShort} · ${snippet}`;

      ctx.save();
      ctx.font = focused ? '600 13px "PingFang SC", "Microsoft YaHei", sans-serif' : '500 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(label).width;
      const padX = focused ? 12 : 9;
      const boxW = tw + padX * 2;
      const boxH = focused ? 30 : 24;
      const clampedBx = Math.max(12, Math.min((viewW || 800) - boxW - 12, sx - boxW / 2));
      const clampedBy = Math.max(58, Math.min((viewH || 600) - 126, sy - boxH - 6));
      const ptrX = Math.max(clampedBx + 10, Math.min(clampedBx + boxW - 10, sx));

      ctx.shadowColor = 'rgba(40, 32, 20, 0.22)';
      ctx.shadowBlur = focused ? 14 : 8;
      ctx.shadowOffsetY = 3;

      ctx.fillStyle = focused ? '#fff8e6' : 'rgba(255, 249, 236, 0.92)';
      ctx.strokeStyle = focused ? '#c99248' : 'rgba(176, 134, 80, 0.65)';
      ctx.lineWidth = focused ? 1.8 : 1.1;

      ctx.beginPath();
      ctx.roundRect(clampedBx, clampedBy, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();

      // Little downward pointer triangle
      ctx.shadowColor = 'transparent';
      ctx.beginPath();
      ctx.moveTo(ptrX - 5, clampedBy + boxH - 1);
      ctx.lineTo(ptrX + 5, clampedBy + boxH - 1);
      ctx.lineTo(ptrX, clampedBy + boxH + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = focused ? '#4e3924' : '#6c5338';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, clampedBx + boxW / 2, clampedBy + boxH / 2 + 0.5);
      ctx.restore();
    }

    /**
     * Generates a high-resolution botanical postcard PNG of the user's entire forest!
     */
    exportPostcardDataURL(statsSummary) {
      const pw = 1600;
      const ph = 1120;
      const off = document.createElement('canvas');
      off.width = pw;
      off.height = ph;
      const octx = off.getContext('2d');

      // Fit whole grand island neatly into postcard
      const b = this._getFullIslandBounds();
      const spanX = Math.max(260, b.maxX - b.minX);
      const spanY = Math.max(200, b.maxY - b.minY);
      const zoom = Math.max(0.38, Math.min(1.5, Math.min((pw * 0.86) / spanX, (ph * 0.72) / spanY)));

      const prevStroll = this.strollMode;
      const prevMonth = this.highlightMonth;
      const prevDate = this.highlightDate;
      this.strollMode = false;
      this.highlightMonth = null;
      this.highlightDate = null;

      this.renderScene(octx, pw, ph, performance.now(), false, {
        camX: (b.minX + b.maxX) / 2,
        camY: (b.minY + b.maxY) / 2 + 12,
        zoom
      });

      this.strollMode = prevStroll;
      this.highlightMonth = prevMonth;
      this.highlightDate = prevDate;

      // Subtle warm postcard frame & bottom caption banner
      octx.save();
      octx.strokeStyle = 'rgba(255, 250, 240, 0.75)';
      octx.lineWidth = 28;
      octx.strokeRect(14, 14, pw - 28, ph - 28);

      // Elegant frosted bottom strip
      octx.fillStyle = 'rgba(252, 248, 239, 0.9)';
      octx.beginPath();
      octx.roundRect(56, ph - 134, pw - 112, 86, 18);
      octx.fill();

      octx.fillStyle = '#344738';
      octx.font = '700 28px "PingFang SC", "Microsoft YaHei", sans-serif';
      octx.fillText('森屿 · GroveDay', 92, ph - 82);

      const meta = `已种下 ${statsSummary.totalTrees} 棵大树 · ${statsSummary.totalSprouts} 棵嫩芽 · ${statsSummary.memoryCount} 枚祈愿木牌 · 连续 ${statsSummary.streak} 天`;
      octx.fillStyle = '#5c7060';
      octx.font = '500 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      octx.fillText(meta, 340, ph - 83);

      const dateText = Grove.Models.formatFullChineseDate(Grove.Models.todayStr());
      octx.textAlign = 'right';
      octx.fillStyle = '#7b8a7d';
      octx.font = '500 18px "PingFang SC", "Microsoft YaHei", sans-serif';
      octx.fillText(dateText, pw - 92, ph - 84);
      octx.restore();

      return off.toDataURL('image/png');
    }
  }

  Grove.ForestCanvasRenderer = ForestCanvasRenderer;
  Grove.ATMOSPHERES = ATMOSPHERES;
})();
