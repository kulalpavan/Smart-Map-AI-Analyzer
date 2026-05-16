// API Base URL
const API_BASE = '/api';

class MapRenderer {
  constructor(mapDivId, canvasId) {
    // ── Leaflet Map ──
    this.map = L.map(mapDivId, {
      center: [14.5, 75.9], // Center of Karnataka
      zoom: 7,
      zoomControl: false,
      attributionControl: true,
      zoomSnap: 1,      // Prevent half-zoom tile loading overhead
      maxZoom: 18,      // Limit depth to reduce tile fetching
      wheelPxPerZoomLevel: 120 // Smoother scroll
    });

    // CartoDB Voyager – professional, desaturated light map
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      subdomains: 'abcd',
      maxZoom: 20,
      attribution: '© <a href="https://cartocdn.com/">CARTO</a> © <a href="https://openstreetmap.org/copyright">OSM</a>',
      updateWhenIdle: true,
      updateWhenZooming: false,
      keepBuffer: 2
    }).addTo(this.map);

    // Layer group for landmark markers
    this._landmarkLayer = L.layerGroup().addTo(this.map);

    // ── Tactical Canvas Overlay ──
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this._syncCanvasSize();

    // ── State ──
    this.graph = { nodes: {}, edges: [] };
    this.paths = []; // Array of { nodes: [], color: str, isBest: bool, label: str }
    this.mode = 'route';
    this.hoveredEdge = null;

    // ── Optimized Events ──
    // Keep canvas perfectly synced with map movement
    this.map.on('move', () => {
      this._syncCanvasSize();
      this.render();
    });

    this.map.on('moveend zoomend', () => {
      this._syncCanvasSize();
      this.render();
    });
    window.addEventListener('resize', () => {
      this.map.invalidateSize();
      this._syncCanvasSize();
      this.render();
    });

    // Intercept click/mousemove on the map
    this.map.on('click', (e) => this._onMapClick(e));
    this.map.on('mousemove', (e) => this._onMapMouseMove(e));

    // Click-to-pick state
    this._pickPopup = null;

    // Start animation loop
    this._animLoop();
  }

  // Keep the canvas pixel-perfect against the map container
  _syncCanvasSize() {
    const container = this.map.getContainer();
    const w = container.offsetWidth;
    const h = container.offsetHeight;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width  = w;
      this.canvas.height = h;
    }
  }

  // Convert a graph node {x:lon, y:lat} → canvas pixel coords
  _project(node) {
    const pt = this.map.latLngToContainerPoint(L.latLng(node.y, node.x));
    return { cx: pt.x, cy: pt.y };
  }

  setMode(mode) {
    this.mode = mode;
    const hint = document.getElementById('hintText');
    if (mode === 'block') {
      hint.textContent = 'Click a road segment to block it';
      this.map.getContainer().style.cursor = 'crosshair';
    } else {
      hint.textContent = 'Click map to pick origin / destination';
      this.map.getContainer().style.cursor = '';
    }
  }

  setGraph(graphData, refit = true) {
    this.graph = graphData;
    if (refit) this._fitBoundsToGraph();
    this.render();
    const bcEl = document.getElementById('blockedCount');
    if (bcEl) bcEl.textContent = this.graph.edges.filter(e => e.blocked).length;
  }

  _fitBoundsToGraph() {
    const nodes = Object.values(this.graph.nodes);
    if (!nodes.length) return;
    const lats = nodes.map(n => n.y);
    const lons = nodes.map(n => n.x);
    this.map.fitBounds([
      [Math.min(...lats), Math.min(...lons)],
      [Math.max(...lats), Math.max(...lons)]
    ], { padding: [40, 40] });
  }

  setPath(pathData) {
    this.paths = [];
    if (!pathData) {
      this.render();
      return;
    }
    
    if (Array.isArray(pathData)) {
      this.paths.push({ nodes: pathData, color: '#2563EB', isBest: true, label: '' });
    } else if (pathData.dijkstra || pathData.astar || pathData.bfs) {
      const best = pathData.best_algorithm;
      if (pathData.dijkstra && pathData.dijkstra.path.length) {
        this.paths.push({ 
          nodes: pathData.dijkstra.path, 
          color: best === 'dijkstra' ? '#10b981' : '#f59e0b', 
          isBest: best === 'dijkstra',
          label: 'Dijkstra'
        });
      }
      if (pathData.astar && pathData.astar.path.length) {
        this.paths.push({ 
          nodes: pathData.astar.path, 
          color: best === 'astar' ? '#10b981' : '#f59e0b', 
          isBest: best === 'astar',
          label: 'A*'
        });
      }
      if (pathData.bfs && pathData.bfs.path.length) {
        this.paths.push({ 
          nodes: pathData.bfs.path, 
          color: best === 'bfs' ? '#10b981' : '#8b5cf6', // Distinct purple color for BFS
          isBest: best === 'bfs',
          label: 'BFS'
        });
      }
    } else if (pathData.path && pathData.path.length) {
      // Manual single-algorithm selection
      this.paths.push({ 
        nodes: pathData.path, 
        color: '#2563EB', // Standard blue for manual selection
        isBest: true, 
        label: pathData.algorithm_used 
      });
    }
    
    if (this.paths.length > 0) this._fitBoundsToPath();
    this.render();
  }

  _fitBoundsToPath() {
    const allPts = [];
    this.paths.forEach(p => {
      p.nodes.forEach(id => {
        const n = this.graph.nodes[id];
        if (n) allPts.push([n.y, n.x]);
      });
    });
    if (allPts.length) this.map.fitBounds(allPts, { padding: [80, 80], maxZoom: 16 });
  }

  // ── Block-mode event handlers ──
  _onMapMouseMove(e) {
    if (this.mode !== 'block') return;
    const pt = this.map.mouseEventToContainerPoint(e.originalEvent);
    const edge = this._closestEdge(pt.x, pt.y, 15);
    if (edge !== this.hoveredEdge) {
      this.hoveredEdge = edge;
      this.map.getContainer().style.cursor = edge ? 'pointer' : 'crosshair';
      this.render();
    }
  }

  async _onMapClick(e) {
    if (this.mode === 'block') {
      // Block mode: find and block nearest edge
      const pt = this.map.mouseEventToContainerPoint(e.originalEvent);
      const edge = this._closestEdge(pt.x, pt.y, 15);
      if (!edge) return;
      try {
        const res = await fetch(`${API_BASE}/block_edge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: edge.source, target: edge.target })
        });
        this.setGraph(await res.json(), false);
        showToast(`Road blocked: ${edge.source} ➜ ${edge.target}`);
        if (this.paths && this.paths.length > 0) document.getElementById('btnFindRoute').click();
      } catch (err) { console.error('block_edge failed', err); }
      return;
    }

    const { lat, lng } = e.latlng;
    
    // Show temporary feedback while geocoding
    const srcInput = document.getElementById('sourceNode');
    const destInput = document.getElementById('destNode');
    const isSettingOrigin = !srcInput.value || (srcInput.value && destInput.value);
    
    if (isSettingOrigin) {
      srcInput.value = 'Locating...';
      destInput.value = '';
      this.setPath(null);
    } else {
      destInput.value = 'Locating...';
    }

    // Reverse geocode with Nominatim
    let placeName = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&namedetails=1&accept-language=en`);
      const d = await r.json();
      let baseName = d.name || d.address?.road || d.display_name?.split(',')[0] || placeName;
      let knName = d.namedetails?.['name:kn'];
      placeName = (knName && !baseName.includes(knName)) ? `${knName} / ${baseName}` : baseName;
    } catch {}

    if (isSettingOrigin) {
      srcInput.value = placeName;
      showToast(`🟢 Origin set: ${placeName}`);
    } else {
      destInput.value = placeName;
      showToast(`🔴 Destination set: ${placeName}`);
      document.getElementById('btnFindRoute').click();
    }
  }

  _closestEdge(cx, cy, tol = 15) {
    // Optimization: Get current map bounds and project to canvas
    // to filter edges that are way too far.
    // But even simpler: just check edges whose projected endpoints
    // are within a reasonable bounding box around (cx, cy)
    let best = null, bestDist = Infinity;
    const boxSize = tol * 2;
    
    for (const edge of this.graph.edges) {
      const sN = this.graph.nodes[edge.source];
      const tN = this.graph.nodes[edge.target];
      if (!sN || !tN) continue;
      
      const s = this._project(sN);
      const t = this._project(tN);
      
      // Bounding box check for performance
      const minX = Math.min(s.cx, t.cx) - tol;
      const maxX = Math.max(s.cx, t.cx) + tol;
      const minY = Math.min(s.cy, t.cy) - tol;
      const maxY = Math.max(s.cy, t.cy) + tol;
      
      if (cx < minX || cx > maxX || cy < minY || cy > maxY) continue;

      const l2 = (t.cx - s.cx) ** 2 + (t.cy - s.cy) ** 2;
      const param = l2 === 0 ? 0 : Math.max(0, Math.min(1,
        ((cx - s.cx) * (t.cx - s.cx) + (cy - s.cy) * (t.cy - s.cy)) / l2));
      const px = s.cx + param * (t.cx - s.cx);
      const py = s.cy + param * (t.cy - s.cy);
      const d = Math.hypot(cx - px, cy - py);
      if (d < bestDist) { bestDist = d; best = edge; }
    }
    return bestDist < tol ? best : null;
  }

  // ── Rendering ──
  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Performance Optimization: Viewport Filtering
    // Only draw edges that are within the current map view
    const bounds = this.map.getBounds();
    const pad = 0.005; // small buffer
    const minX = bounds.getWest() - pad, maxX = bounds.getEast() + pad;
    const minY = bounds.getSouth() - pad, maxY = bounds.getNorth() + pad;

    // Draw road edges (optimized to hide base map for cleaner UI)
    for (const edge of this.graph.edges) {
      const sN = this.graph.nodes[edge.source];
      const tN = this.graph.nodes[edge.target];
      if (!sN || !tN) continue;

      // HIDE BASE MAP: Only draw if the edge is blocked or currently hovered
      if (!edge.blocked && edge !== this.hoveredEdge) continue;

      // Fast viewport intersection check
      if (sN.x < minX && tN.x < minX) continue;
      if (sN.x > maxX && tN.x > maxX) continue;
      if (sN.y < minY && tN.y < minY) continue;
      if (sN.y > maxY && tN.y > maxY) continue;

      this._drawEdge(ctx, edge, false, edge === this.hoveredEdge);
    }

    // Draw route paths on top
    this.paths.forEach(p => {
      for (let i = 0; i < p.nodes.length - 1; i++) {
        const u = p.nodes[i];
        const v = p.nodes[i + 1];
        const e = this.graph.edges.find(edge =>
          (edge.source === u && edge.target === v) ||
          (edge.source === v && edge.target === u)
        );
        if (e) this._drawEdge(ctx, e, true, false, p.color, p.isBest);
      }
    });

    // Draw markers for all paths
    this.paths.forEach(p => {
      if (p.nodes.length) {
        this._drawMarker(ctx, p.nodes[0], 'start');
        this._drawMarker(ctx, p.nodes[p.nodes.length - 1], 'end');
      }
    });
  }

  _drawEdge(ctx, edge, isPath = false, isHovered = false, pathColor = '#2563EB', isBest = false) {
    const sN = this.graph.nodes[edge.source];
    const tN = this.graph.nodes[edge.target];
    if (!sN || !tN) return;
    const s = this._project(sN);
    const t = this._project(tN);

    ctx.lineCap = 'round';

    if (isPath) {
      // Glow layer
      ctx.beginPath();
      ctx.moveTo(s.cx, s.cy); ctx.lineTo(t.cx, t.cy);
      ctx.strokeStyle = pathColor + '22'; // 18% opacity
      ctx.lineWidth = isBest ? 14 : 10;
      ctx.setLineDash([]);
      ctx.stroke();

      // Main line
      ctx.beginPath();
      ctx.moveTo(s.cx, s.cy); ctx.lineTo(t.cx, t.cy);
      ctx.strokeStyle = pathColor;
      ctx.lineWidth = isBest ? 5 : 3;
      if (isBest) {
        ctx.setLineDash([10, 15]);
        ctx.lineDashOffset = -((performance.now() / 30) % 25);
      } else {
        ctx.setLineDash([5, 10]);
        ctx.lineDashOffset = -((performance.now() / 60) % 15);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.beginPath();
      ctx.moveTo(s.cx, s.cy); ctx.lineTo(t.cx, t.cy);

      if (edge.blocked) {
        ctx.strokeStyle = 'rgba(239,68,68,0.8)';
        ctx.lineWidth = 3;
      } else if (isHovered) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 3;
      } else {
        ctx.strokeStyle = edge.isHighway
          ? 'rgba(100,116,139,0.35)'
          : 'rgba(148,163,184,0.20)';
        ctx.lineWidth = edge.isHighway ? 2 : 1.2;
      }
      ctx.setLineDash([]);
      ctx.stroke();
    }
  }

  _drawMarker(ctx, nodeId, type) {
    const node = this.graph.nodes[nodeId];
    if (!node) return;
    const { cx, cy } = this._project(node);
    const color = type === 'start' ? '#10b981' : '#ef4444';

    // Radial glow
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 18);
    g.addColorStop(0, color + '55');
    g.addColorStop(1, color + '00');
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    // Pulse ring
    const pulse = 9 + Math.sin(performance.now() / 250) * 3;
    ctx.beginPath();
    ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
    ctx.strokeStyle = color + '66';
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.stroke();

    // Main filled circle
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();

    // Center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }

  _animLoop() {
    // Re-render continuously for path animations (pulses, dashes)
    // Since base map is hidden, render() is extremely fast.
    if (this.paths.length > 0 || this.mode === 'block') {
      this.render();
    }
    requestAnimationFrame(() => this._animLoop());
  }

  // Legacy compat – sidebar collapse calls this
  resize() {
    this.map.invalidateSize();
    this._syncCanvasSize();
    this.render();
  }
}

// ── Globals ──
let landmarks = [];
let lastReportData = null;
const renderer = new MapRenderer('mapCanvas', 'tacticalCanvas');

// ── App Lifecycle ──
async function initApp() {
  setLoaderStatus('Connecting to backend...', 20);
  try {
    const graphRes = await fetch(`${API_BASE}/graph`);
    const graphData = await graphRes.json();
    
    if (graphData.status === 'building') {
      setLoaderStatus('Downloading Karnataka state map (this may take a minute)...', 50);
      setTimeout(initApp, 3000); // Poll every 3 seconds
      return;
    }
    
    const landmarkRes = await fetch(`${API_BASE}/landmarks`);
    
    setLoaderStatus('Parsing coordinates...', 70);
    renderer.setGraph(graphData);

    setLoaderStatus('Loading landmarks...', 90);
    landmarks = await landmarkRes.json();
    populatePOIList();

    setupAutocomplete('sourceNode', 'sourceList');
    setupAutocomplete('destNode', 'destList');

    setLoaderStatus('Ready!', 100);
    setTimeout(() => document.getElementById('loadingOverlay').classList.add('fade-out'), 600);
  } catch (err) {
    console.error('Init failed:', err);
    setLoaderStatus('Connection error – is the backend running?', 0);
    showToast('Failed to connect to backend server', 'error');
  }
}

function setLoaderStatus(text, pct) {
  document.getElementById('loaderStatus').textContent = text;
  document.getElementById('loaderFill').style.width = `${pct}%`;
}

function showToast(message, type = 'info') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `
    <i class="fas ${type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}"
       style="color:${type === 'error' ? '#ef4444' : '#2563eb'}"></i>
    <span>${message}</span>`;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 400); }, 3000);
}

// ── Mode / Sidebar ──
window.setMode = (mode) => {
  renderer.setMode(mode);
  document.getElementById('modeRoute').classList.toggle('active', mode === 'route');
  document.getElementById('modeBlock').classList.toggle('active', mode === 'block');
  document.getElementById('routePanel').classList.toggle('hidden', mode !== 'route');
  document.getElementById('blockPanel').classList.toggle('hidden', mode !== 'block');
};

// Called from Leaflet popup buttons
window.setPickedLocation = (name, type) => {
  if (type === 'origin') {
    document.getElementById('sourceNode').value = name;
    showToast(`🟢 Origin set: ${name}`);
  } else {
    document.getElementById('destNode').value = name;
    showToast(`🔴 Destination set: ${name}`);
  }
  renderer.map.closePopup();
  renderer._pickPopup = null;
};

// Algo card selection
document.querySelectorAll('.algo-option').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.algo-option').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    card.querySelector('input').checked = true;
  });
});

// Swap
document.getElementById('swapBtn').addEventListener('click', () => {
  const s = document.getElementById('sourceNode');
  const d = document.getElementById('destNode');
  [s.value, d.value] = [d.value, s.value];
});

// ── Autocomplete ──
function setupAutocomplete(inputId, listId) {
  const input = document.getElementById(inputId);
  const list  = document.getElementById(listId);
  input.addEventListener('input', () => {
    const q = input.value.toLowerCase();
    list.innerHTML = '';
    if (!q) { list.style.display = 'none'; return; }
    const hits = landmarks.filter(l => l.name.toLowerCase().includes(q)).slice(0, 6);
    if (!hits.length) { list.style.display = 'none'; return; }
    hits.forEach(m => {
      const item = document.createElement('div');
      item.className = 'autocomplete-item';
      item.textContent = m.name;
      item.onclick = () => { input.value = m.name; list.style.display = 'none'; };
      list.appendChild(item);
    });
    list.style.display = 'block';
  });
  document.addEventListener('click', (e) => { if (e.target !== input) list.style.display = 'none'; });
}

// ── POI List ──
function populatePOIList() {
  const container = document.getElementById('poiList');
  if (!container) return;
  container.innerHTML = '';

  // Clear existing map markers
  renderer._landmarkLayer.clearLayers();

  [...landmarks].sort((a, b) => a.name.localeCompare(b.name)).forEach(lm => {
    // Sidebar list item
    const item = document.createElement('div');
    item.className = 'poi-item';
    item.innerHTML = `<div class="poi-item-icon"><i class="fas fa-location-dot"></i></div>
                      <div class="poi-item-name">${lm.name}</div>`;
    item.onclick = () => {
      renderer.map.flyTo([lm.lat, lm.lon], 14, { duration: 1.2 });
      showToast(`Navigated to ${lm.name}`);
      const src = document.getElementById('sourceNode');
      const dst = document.getElementById('destNode');
      if (!src.value) src.value = lm.name;
      else if (!dst.value) dst.value = lm.name;
    };
    container.appendChild(item);

    // Map dot marker
    const marker = L.circleMarker([lm.lat, lm.lon], {
      radius: 5,
      fillColor: '#2563EB',
      color: '#fff',
      weight: 1.5,
      opacity: 1,
      fillOpacity: 0.85
    });
    marker.bindTooltip(lm.name, { direction: 'top', offset: [0, -6], className: 'lm-tooltip' });
    marker.on('click', () => {
      window.setPickedLocation(lm.name, document.getElementById('sourceNode').value ? 'dest' : 'origin');
      renderer.map.flyTo([lm.lat, lm.lon], 13, { duration: 0.8 });
    });
    renderer._landmarkLayer.addLayer(marker);
  });
}

// ── Route Finding ──
document.getElementById('btnFindRoute').addEventListener('click', async () => {
  const start = document.getElementById('sourceNode').value.trim();
  const end   = document.getElementById('destNode').value.trim();
  if (!start || !end) { showToast('Please specify both origin and destination', 'error'); return; }

  const algo = document.querySelector('input[name="algorithm"]:checked').value;
  const prefs = {
    avoidToll:    document.getElementById('prefAvoidToll').checked,
    avoidHighway: document.getElementById('prefAvoidHighway').checked
  };

  updateStats('--', '--', '--', 'Computing…', 'status-computing');
  try {
    const res = await fetch(`${API_BASE}/path`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: start, destination: end, algorithm: algo, preferences: prefs })
    });
    if (!res.ok) throw new Error('Path not found');
    const data = await res.json();
    renderer.setPath(data);
    
    const algoDisplay = algo === 'auto' ? `Auto: ${data.best_algorithm.toUpperCase()}` : data.algorithm_used.toUpperCase();
    
    // Store for PDF Report
    lastReportData = {
      source: start,
      destination: end,
      algoDisplay: algoDisplay,
      distance: algo === 'auto' ? data[data.best_algorithm].distance : data.distance,
      time: algo === 'auto' ? data[data.best_algorithm].time : data.time,
      reportText: data.report
    };

    if (algo === 'auto') {
      const best = data[data.best_algorithm];
      updateStats(`${best.distance} km`, `${best.time} min`, best.path.length - 1, 'Auto Selected', 'status-ready');
      updateRouteLog(best.path, data.best_algorithm);
      showReport(data.report, data.best_algorithm);
      updateProfileWidget(best);
    } else {
      updateStats(`${data.distance} km`, `${data.time} min`, data.path.length - 1, 'Success', 'status-ready');
      updateRouteLog(data.trace, data.algorithm_used);
      showReport(data.report, data.algorithm_used);
      updateProfileWidget(data);
    }
    
    showToast(`Route via ${algoDisplay}`);
  } catch (err) {
    renderer.setPath(null);
    updateStats('--', '--', '--', 'No Route', 'status-error');
    updateRouteLog([], '');
    hideReport();
    showToast('Could not find a path between these locations', 'error');
  }
});

// Dual Language Support for PDF
const knTranslations = {
  "Mangaluru": "ಮಂಗಳೂರು", "Mangalore": "ಮಂಗಳೂರು",
  "Bengaluru": "ಬೆಂಗಳೂರು", "Bangalore": "ಬೆಂಗಳೂರು",
  "Udupi": "ಉಡುಪಿ", "Mysuru": "ಮೈಸೂರು", "Mysore": "ಮೈಸೂರು",
  "Hubballi": "ಹುಬ್ಬಳ್ಳಿ", "Hubli": "ಹುಬ್ಬಳ್ಳಿ", "Dharwad": "ಧಾರವಾಡ",
  "Belagavi": "ಬೆಳಗಾವಿ", "Belgaum": "ಬೆಳಗಾವಿ", "Shivamogga": "ಶಿವಮೊಗ್ಗ",
  "Shimoga": "ಶಿವಮೊಗ್ಗ", "Tumakuru": "ತುಮಕೂರು", "Tumkur": "ತುಮಕೂರು",
  "Ballari": "ಬಳ್ಳಾರಿ", "Bellary": "ಬಳ್ಳಾರಿ", "Kalaburagi": "ಕಲಬುರಗಿ",
  "Gulbarga": "ಕಲಬುರಗಿ", "Davanagere": "ದಾವಣಗೆರೆ", "Davangere": "ದಾವಣಗೆರೆ",
  "Vijayapura": "ವಿಜಯಪುರ", "Bijapur": "ವಿಜಯಪುರ", "Hassan": "ಹಾಸನ",
  "Chikkamagaluru": "ಚಿಕ್ಕಮಗಳೂರು", "Bidar": "ಬೀದರ್", "Raichur": "ರಾಯಚೂರು",
  "Koppal": "ಕೊಪ್ಪಳ", "Gadag": "ಗದಗ", "Haveri": "ಹಾವೇರಿ",
  "Chitradurga": "ಚಿತ್ರದುರ್ಗ", "Karwar": "ಕಾರವಾರ", "Madikeri": "ಮಡಿಕೇರಿ",
  "Kolar": "ಕೋಲಾರ", "Mandya": "ಮಂಡ್ಯ", "Chamarajanagar": "ಚಾಮರಾಜನಗರ",
  "Yadgir": "ಯಾದಗಿರಿ", "Bagalkot": "ಬಾಗಲಕೋಟೆ", "Ramanagara": "ರಾಮನಗರ",
  "Chikkaballapur": "ಚಿಕ್ಕಬಳ್ಳಾಪುರ", "Gokarna": "ಗೋಕರ್ಣ", "Surathkal": "ಸುರತ್ಕಲ್",
  "Manipal": "ಮಣಿಪಾಲ", "Kundapura": "ಕುಂದಾಪುರ", "Karkala": "ಕಾರ್ಕಳ", "Ullal": "ಉಳ್ಳಾಲ"
};

function formatDualLanguage(name) {
  if (!name || name.includes('/')) return name;
  for (const [eng, kan] of Object.entries(knTranslations)) {
    const hasEng = name.toLowerCase().includes(eng.toLowerCase());
    const hasKan = name.includes(kan);
    if (hasEng && !hasKan) {
      return `${kan} / ${name}`;
    } else if (hasKan && !hasEng) {
      return `${name} / ${eng}`;
    }
  }
  return name;
}

// PDF Report Generation
document.getElementById('btnViewReport')?.addEventListener('click', () => {
  if (!lastReportData) {
    showToast('No report available. Please calculate a route first.', 'error');
    return;
  }
  
  const dualSource = formatDualLanguage(lastReportData.source);
  const dualDest = formatDualLanguage(lastReportData.destination);
  
  const printDiv = document.createElement('div');
  printDiv.style.padding = '40px';
  printDiv.style.fontFamily = 'Inter, sans-serif';
  printDiv.style.color = '#0F172A';
  printDiv.innerHTML = `
    <div style="border-bottom: 2px solid #2563EB; padding-bottom: 20px; margin-bottom: 30px; display: flex; align-items: center; justify-content: space-between;">
      <div>
        <h1 style="color: #1E293B; margin: 0 0 5px 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">Smart AI Route Analysis</h1>
        <h2 style="color: #64748B; margin: 0; font-weight: 500; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;">Official Logistics Report</h2>
      </div>
      <div style="background: #2563EB; color: white; padding: 10px 20px; border-radius: 6px; font-weight: 700; font-size: 12px; letter-spacing: 1px;">
        STATUS: VERIFIED
      </div>
    </div>
    
    <div style="display: flex; justify-content: space-between; margin-bottom: 30px; background: #F8FAFC; border: 1px solid #E2E8F0; padding: 20px; border-radius: 8px;">
      <div style="width: 48%;">
        <p style="margin: 0 0 5px 0; color: #64748B; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;">Origin Point</p>
        <p style="margin: 0; font-weight: 600; font-size: 15px; color: #0F172A;">${dualSource}</p>
      </div>
      <div style="width: 48%; text-align: right;">
        <p style="margin: 0 0 5px 0; color: #64748B; font-size: 12px; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px;">Destination Point</p>
        <p style="margin: 0; font-weight: 600; font-size: 15px; color: #0F172A;">${dualDest}</p>
      </div>
    </div>

    <div style="display: flex; gap: 20px; margin-bottom: 35px;">
      <div style="flex: 1; padding: 20px; border: 1px solid #E2E8F0; border-radius: 8px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <h3 style="margin: 0 0 8px 0; color: #64748B; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">Total Distance</h3>
        <p style="font-size: 26px; font-weight: 800; margin: 0; color: #2563EB;">${lastReportData.distance} <span style="font-size: 16px; font-weight: 600;">km</span></p>
      </div>
      <div style="flex: 1; padding: 20px; border: 1px solid #E2E8F0; border-radius: 8px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <h3 style="margin: 0 0 8px 0; color: #64748B; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">Estimated Time</h3>
        <p style="font-size: 26px; font-weight: 800; margin: 0; color: #8B5CF6;">${lastReportData.time} <span style="font-size: 16px; font-weight: 600;">min</span></p>
      </div>
      <div style="flex: 1; padding: 20px; border: 1px solid #E2E8F0; border-radius: 8px; text-align: center; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
        <h3 style="margin: 0 0 8px 0; color: #64748B; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px;">Primary Engine</h3>
        <p style="font-size: 20px; font-weight: 700; margin: 0; color: #10B981; padding-top: 6px;">${lastReportData.algoDisplay}</p>
      </div>
    </div>

    <div style="background: #F1F5F9; border-left: 4px solid #3B82F6; padding: 25px; border-radius: 0 8px 8px 0;">
      <h3 style="margin: 0 0 15px 0; color: #1E293B; font-size: 16px; text-transform: uppercase; letter-spacing: 0.5px;"><i class="fas fa-microchip" style="margin-right: 8px; color: #3B82F6;"></i> System Diagnostics & Reasoning</h3>
      <div style="margin: 0; line-height: 1.6; color: #334155; font-size: 14px;">${lastReportData.reportText}</div>
    </div>
    
    <div style="margin-top: 50px; text-align: center; color: #94A3B8; font-size: 12px;">
      Generated by Smart AI Map Analyzer • ${new Date().toLocaleString()}
    </div>
  `;
  
  const opt = {
    margin:       [15, 15],
    filename:     'Route_Analysis_Report.pdf',
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2 },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };
  
  showToast('Generating PDF Report...', 'info');
  html2pdf().set(opt).from(printDiv).save().then(() => {
    showToast('Report downloaded successfully!');
  }).catch(e => {
    console.error(e);
    showToast('Failed to generate PDF', 'error');
  });
});

function showReport(text, algo) {
  const container = document.getElementById('reportSection');
  if (!container) return;
  container.classList.remove('hidden');
  const content = document.getElementById('reportContent');
  content.innerHTML = `
    <div class="report-header">
      <i class="fas fa-microchip"></i> AI Analysis Report
      <span class="report-badge">${algo.toUpperCase()}</span>
    </div>
    <div class="report-text">${text}</div>
  `;
}

function hideReport() {
  const container = document.getElementById('reportSection');
  if (container) container.classList.add('hidden');
}

function updateRouteLog(trace, algo) {
  const container = document.getElementById('routeLog');
  const section   = document.getElementById('logSection');
  if (!container || !section) return;
  if (!trace || !trace.length) {
    section.classList.add('hidden');
    container.innerHTML = '<p class="trace-placeholder">Compute a route to see trace…</p>';
    return;
  }
  section.classList.remove('hidden');
  container.innerHTML = '';
  const display = trace.length > 15 ? [...trace.slice(0, 7), '...', ...trace.slice(-7)] : trace;
  display.forEach((nodeId, i) => {
    const el = document.createElement('div');
    el.className = 'log-entry';
    if (nodeId === '...') {
      el.innerHTML = '<span style="color:#64748b">… intermediate nodes …</span>';
    } else {
      const label = i === 0 ? 'Start' : i === display.length - 1 ? 'End' : 'Via';
      el.innerHTML = `<span class="log-entry-val">${label}</span><span class="log-entry-text">#${nodeId}</span>`;
    }
    container.appendChild(el);
  });
}

function updateStats(dist, time, hops, status, cls) {
  document.getElementById('statDistance').textContent = dist;
  document.getElementById('statTime').textContent     = time;
  document.getElementById('statHops').textContent     = hops;
  const el = document.getElementById('statStatus');
  el.textContent = status;
  el.className   = `s-val ${cls}`;
}

function updateProfileWidget(data) {
  if (!data) return;
  // Dynamic Network Load: Heavy if trip is >60 mins, Moderate >30 mins
  const loadEl = document.getElementById('profileNetworkLoad');
  if (loadEl) loadEl.textContent = data.time > 60 ? 'Heavy' : (data.time > 30 ? 'Moderate' : 'Normal');
  
  // Dynamic Active Units: Proxy calculation (1 tactical unit per 10km of route)
  const unitsEl = document.getElementById('profileActiveUnits');
  if (unitsEl) unitsEl.textContent = Math.max(1, Math.round(data.distance / 10));
  
  // Visual Progress Feedback
  const progressEl = document.getElementById('profileProgressBar');
  if (progressEl) {
    progressEl.style.width = '100%';
    progressEl.style.backgroundColor = '#10B981'; // Success Green
  }
}

// ── Map Controls ──
document.getElementById('btnZoomIn').addEventListener('click',  () => renderer.map.zoomIn());
document.getElementById('btnZoomOut').addEventListener('click', () => renderer.map.zoomOut());
document.getElementById('btnFitMap').addEventListener('click',  () => renderer._fitBoundsToGraph());

// ── Traffic Simulation ──
document.getElementById('btnSimulateTraffic').addEventListener('click', async () => {
  try {
    const res = await fetch(`${API_BASE}/simulate_traffic`, { method: 'POST' });
    renderer.setGraph(await res.json(), false);
    showToast('Traffic conditions updated');
    if (renderer.paths && renderer.paths.length > 0) document.getElementById('btnFindRoute').click();
  } catch { showToast('Simulation failed', 'error'); }
});

document.getElementById('btnReset').addEventListener('click', async () => {
  try {
    const res = await fetch(`${API_BASE}/reset`, { method: 'POST' });
    renderer.setGraph(await res.json());
    renderer.setPath(null);
    updateStats('--', '--', '--', 'Ready', 'status-ready');
    document.getElementById('sourceNode').value = '';
    document.getElementById('destNode').value   = '';
    showToast('System reset successfully');
  } catch { showToast('Reset failed', 'error'); }
});

// ── Chatbot Logic ──
const chatToggle = document.getElementById('btnChatToggle');
const chatClose = document.getElementById('btnChatClose');
const chatWindow = document.getElementById('chatWindow');
const chatInput = document.getElementById('chatInput');
const btnChatSend = document.getElementById('btnChatSend');
const chatBody = document.getElementById('chatBody');

function toggleChat() {
  chatWindow.classList.toggle('hidden');
  if (!chatWindow.classList.contains('hidden')) {
    chatInput.focus();
  }
}

chatToggle?.addEventListener('click', toggleChat);
chatClose?.addEventListener('click', toggleChat);

// Wire up the chat button in the profile widget as well
const profileChatBtn = document.querySelector('.card-btn-secondary');
profileChatBtn?.addEventListener('click', toggleChat);

function addChatMessage(text, sender) {
  const msgDiv = document.createElement('div');
  msgDiv.className = `chat-message ${sender}`;
  const contentDiv = document.createElement('div');
  contentDiv.className = 'msg-content';
  contentDiv.textContent = text;
  msgDiv.appendChild(contentDiv);
  chatBody.appendChild(msgDiv);
  chatBody.scrollTop = chatBody.scrollHeight;
}
let chatMemory = { lastSrc: null, lastDst: null };

function handleChatSend() {
  const text = chatInput.value.trim();
  if (!text) return;
  
  // User message
  addChatMessage(text, 'user');
  chatInput.value = '';
  
  // Simulate AI Thinking
  setTimeout(() => {
    const lowerText = text.toLowerCase().replace(/[^\w\s\?]/g, '');
    let response = "I am an AI assistant. Please select an origin and destination on the map, then click 'Analyze Intelligence' to calculate a route.";
    
    // Distance/Routing matching
    const distMatch1 = lowerText.match(/(?:distance between|route from|path from)\s+([a-z\s]+?)\s+(?:and|to)\s+([a-z\s]+?)(?:\?|$)/i);
    const distMatch2 = lowerText.match(/(?:how far is|distance from)\s+([a-z\s]+?)\s+(?:from|to)\s+([a-z\s]+?)(?:\?|$)/i);
    const distMatch = distMatch1 || distMatch2;
    
    // Memory partial matches
    const partialTo = lowerText.match(/(?:what about to|and to|distance to|route to|how far to|to)\s+([a-z\s]+?)(?:\?|$)/i);
    const partialFrom = lowerText.match(/(?:what about from|and from|distance from|route from|how far from|from)\s+([a-z\s]+?)(?:\?|$)/i);
    const partialGeneric = lowerText.match(/(?:what about|and)\s+([a-z\s]+?)(?:\?|$)/i);
    
    let src = null;
    let dst = null;

    if (distMatch) {
      src = distMatch[1].trim();
      dst = distMatch[2].trim();
    } else if ((partialTo || partialGeneric) && (chatMemory.lastSrc || chatMemory.lastDst)) {
      const match = partialTo || partialGeneric;
      src = chatMemory.lastSrc || chatMemory.lastDst; // Default to extending from the same origin
      dst = match[1].trim();
    } else if (partialFrom && (chatMemory.lastDst || chatMemory.lastSrc)) {
      src = partialFrom[1].trim();
      dst = chatMemory.lastDst || chatMemory.lastSrc;
    }
    
    if (src && dst) {
      // Cleanup trailing words
      src = src.replace(/\b(please|tell|me)\b/ig, '').trim();
      dst = dst.replace(/\b(please|tell|me)\b/ig, '').trim();
      
      response = `Calculating route from ${src} to ${dst}...`;
      
      fetch(`${API_BASE}/path`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: src, destination: dst, algorithm: 'auto', preferences: {} })
      }).then(r => {
         if (!r.ok) throw new Error();
         return r.json();
      }).then(data => {
         const best = data[data.best_algorithm];
         let r_src = data.resolved_source && isNaN(data.resolved_source) ? data.resolved_source : src;
         let r_dst = data.resolved_dest && isNaN(data.resolved_dest) ? data.resolved_dest : dst;
         
         // Update Memory
         chatMemory.lastSrc = r_src;
         chatMemory.lastDst = r_dst;
         
         addChatMessage(`The optimal distance between ${r_src} and ${r_dst} is approximately ${best.distance} km. The estimated driving time is ${best.time} minutes. I have plotted this on the map.`, 'bot');
         
         // Update UI map and stats
         renderer.setPath(data);
         document.getElementById('sourceNode').value = r_src;
         document.getElementById('destNode').value = r_dst;
         
         lastReportData = {
           source: r_src,
           destination: r_dst,
           algoDisplay: `Auto: ${data.best_algorithm.toUpperCase()}`,
           distance: best.distance,
           time: best.time,
           reportText: data.report
         };
         
         updateStats(`${best.distance} km`, `${best.time} min`, best.path.length - 1, 'Auto Selected', 'status-ready');
         updateRouteLog(best.path, data.best_algorithm);
         showReport(data.report, data.best_algorithm);
         updateProfileWidget(best);
      }).catch(err => {
         addChatMessage(`I couldn't find a valid route between ${src} and ${dst}. They might not be connected or the names are incorrect.`, 'bot');
      });
      
    } else if (lowerText.includes('blocked')) {
      const blockedEdges = renderer.graph.edges.filter(e => e.blocked).length;
      response = `There are currently ${blockedEdges} blocked road segments in the network.`;
    } else if (lowerText.includes('clear') && (lowerText.includes('block') || lowerText.includes('traffic') || lowerText.includes('map') || lowerText.includes('reset'))) {
      document.getElementById('btnReset').click();
      response = "I have cleared all road blocks and traffic congestion from the map.";
    } else if (lowerText.includes('hello') || lowerText.includes('hi')) {
      response = "Hello! I am the Karnataka Navigator Tactical AI. How can I assist you with your mission today?";
    } else if (lowerText.includes('route') || lowerText.includes('path') || lowerText.includes('navigate')) {
      response = "To find a route, simply ask me: 'what is the distance between Mangalore and Udupi' or 'route from Bangalore to Mysore'.";
    } else if (lowerText.includes('traffic') || lowerText.includes('simulate')) {
      document.getElementById('btnSimulateTraffic').click();
      response = "Traffic simulation injected! You will see live congestion data on the map now.";
    } else if (lowerText.includes('report') || lowerText.includes('pdf')) {
      response = "After calculating a route, click the 'View Report' button in the top right profile widget to download a verified PDF logistics report.";
    } else if (lowerText.includes('thank')) {
      response = "You're welcome! Command center out.";
    }
    
    addChatMessage(response, 'bot');
  }, 600);
}

btnChatSend?.addEventListener('click', handleChatSend);
chatInput?.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') handleChatSend();
});

initApp();
