// API Base URL
const API_BASE = '/api';

class MapRenderer {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    this.graph = { nodes: {}, edges: [] };
    this.path = null;

    // Viewport mapping
    this.minX = 0; this.maxX = 1;
    this.minY = 0; this.maxY = 1;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;

    this.padding = 40;
    this.mode = 'route'; // 'route' or 'block'

    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Interaction
    this.canvas.addEventListener('click', (e) => this.handleClick(e));

    // Hover effect for edges
    this.hoveredEdge = null;
    this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
  }

  setMode(mode) {
    this.mode = mode;
    const hint = document.getElementById('hintText');
    if (mode === 'block') {
      hint.textContent = 'Click road to block it';
    } else {
      hint.textContent = 'Select points in sidebar';
    }
  }

  setGraph(graphData) {
    this.graph = graphData;
    this.calculateBounds();
    this.render();

    // Update blocked count
    const blockedCount = this.graph.edges.filter(e => e.blocked).length;
    const bcEl = document.getElementById('blockedCount');
    if (bcEl) bcEl.textContent = blockedCount;
  }

  calculateBounds() {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const nodeIds = Object.keys(this.graph.nodes);
    if (nodeIds.length === 0) return;

    for (const nodeId of nodeIds) {
      const n = this.graph.nodes[nodeId];
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    }
    this.minX = minX; this.maxX = maxX;
    this.minY = minY; this.maxY = maxY;
    this.fitToScreen();
  }

  fitToScreen() {
    const usableWidth = this.canvas.width - this.padding * 2;
    const usableHeight = this.canvas.height - this.padding * 2;

    const scaleX = usableWidth / (this.maxX - this.minX || 1);
    const scaleY = usableHeight / (this.maxY - this.minY || 1);
    this.zoom = Math.min(scaleX, scaleY);

    this.panX = (usableWidth - (this.maxX - this.minX) * this.zoom) / 2 + this.padding;
    this.panY = (usableHeight - (this.maxY - this.minY) * this.zoom) / 2 + this.padding;
    this.render();
  }

  mapNodeToCanvas(n) {
    return {
      cx: (n.x - this.minX) * this.zoom + this.panX,
      cy: this.canvas.height - ((n.y - this.minY) * this.zoom + this.panY)
    };
  }

  canvasToCoords(cx, cy) {
    return {
      x: (cx - this.panX) / this.zoom + this.minX,
      y: (this.canvas.height - cy - this.panY) / this.zoom + this.minY
    };
  }

  setPath(path) {
    this.path = path;
    this.render();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
    this.fitToScreen();
  }

  getTrafficColor(edge) {
    if (edge.blocked) return '#ef4444'; // Red for blocked
    return 'rgba(148, 163, 184, 0.15)'; // Subtle slate for all other roads
  }

  handleMouseMove(e) {
    if (this.mode !== 'block') return;

    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const edge = this.findClosestEdge(x, y, 15);
    if (edge !== this.hoveredEdge) {
      this.hoveredEdge = edge;
      this.canvas.style.cursor = edge ? 'pointer' : 'crosshair';
      this.render();
    }
  }

  async handleClick(e) {
    if (this.mode !== 'block') return;

    const rect = this.canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const closestEdge = this.findClosestEdge(clickX, clickY, 15);

    if (closestEdge) {
      try {
        const res = await fetch(`${API_BASE}/block_edge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: closestEdge.source, target: closestEdge.target })
        });
        const graphData = await res.json();
        this.setGraph(graphData);
        showToast(`Road blocked: ${closestEdge.source} → ${closestEdge.target}`);

        // Auto-recalc if path exists
        if (this.path) document.getElementById('btnFindRoute').click();
      } catch (err) {
        console.error("Failed to block edge", err);
      }
    }
  }

  findClosestEdge(clickX, clickY, tolerance = 10) {
    let closestEdge = null;
    let minDist = Infinity;

    for (const edge of this.graph.edges) {
      const sNode = this.graph.nodes[edge.source];
      const tNode = this.graph.nodes[edge.target];
      if (!sNode || !tNode) continue;

      const s = this.mapNodeToCanvas(sNode);
      const t = this.mapNodeToCanvas(tNode);

      const l2 = Math.pow(s.cx - t.cx, 2) + Math.pow(s.cy - t.cy, 2);
      let t_val = 0;
      if (l2 !== 0) {
        t_val = Math.max(0, Math.min(1, ((clickX - s.cx) * (t.cx - s.cx) + (clickY - s.cy) * (t.cy - s.cy)) / l2));
      }
      const projX = s.cx + t_val * (t.cx - s.cx);
      const projY = s.cy + t_val * (t.cy - s.cy);

      const dist = Math.sqrt(Math.pow(clickX - projX, 2) + Math.pow(clickY - projY, 2));

      if (dist < minDist) {
        minDist = dist;
        closestEdge = edge;
      }
    }

    return minDist < tolerance ? closestEdge : null;
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw all edges
    this.ctx.lineCap = 'round';
    for (const edge of this.graph.edges) {
      this.drawEdge(edge, false);
    }

    // Draw hovered edge
    if (this.hoveredEdge) {
      this.drawEdge(this.hoveredEdge, false, true);
    }

    // Draw path edges on top
    if (this.path) {
      for (let i = 0; i < this.path.length - 1; i++) {
        const u = this.path[i];
        const v = this.path[i + 1];
        const edge = this.graph.edges.find(e => (e.source === u && e.target === v) || (e.source === v && e.target === u));
        if (edge) this.drawEdge(edge, true);
      }

      // Draw start/end markers
      this.drawMarker(this.path[0], 'start');
      this.drawMarker(this.path[this.path.length - 1], 'end');
    }

    // Draw landmark labels
    this.drawLandmarks();
  }

  drawLandmarks() {
    if (!landmarks || landmarks.length === 0) return;

    this.ctx.font = '700 13px "Outfit", sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    // Track drawn bounding boxes to avoid collisions
    const drawnBoxes = [];

    for (const lm of landmarks) {
      const coords = this.mapNodeToCanvas({ x: lm.lon, y: lm.lat });
      
      // Skip if off-screen
      if (coords.cx < 0 || coords.cx > this.canvas.width || coords.cy < 0 || coords.cy > this.canvas.height) continue;

      // Dynamic filtering based on zoom
      const index = landmarks.indexOf(lm);
      if (this.zoom < 300 && index > 12) continue; 
      if (this.zoom < 150 && index > 6) continue;

      // Measure text
      const metrics = this.ctx.measureText(lm.name);
      const textW = metrics.width + 16;
      const textH = 24;
      
      const box = {
        x1: coords.cx - textW / 2,
        y1: coords.cy - 30,
        x2: coords.cx + textW / 2,
        y2: coords.cy - 6
      };

      // Collision detection
      const isOverlapping = drawnBoxes.some(b => {
        return !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2);
      });

      if (isOverlapping) continue;
      drawnBoxes.push(box);

      // Marker dot
      this.ctx.beginPath();
      this.ctx.arc(coords.cx, coords.cy, 3, 0, Math.PI * 2);
      this.ctx.fillStyle = '#60a5fa';
      this.ctx.fill();

      // Text Background (Capsule)
      this.ctx.beginPath();
      this.ctx.roundRect(box.x1, box.y1, textW, textH, 6);
      this.ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
      this.ctx.fill();
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      this.ctx.lineWidth = 1;
      this.ctx.stroke();

      // Text
      this.ctx.fillStyle = '#fff';
      this.ctx.fillText(lm.name, coords.cx, coords.cy - 18);
    }
  }
}

  drawEdge(edge, isPathEdge = false, isHovered = false) {
    const s = this.mapNodeToCanvas(this.graph.nodes[edge.source]);
    const t = this.mapNodeToCanvas(this.graph.nodes[edge.target]);

    if (isPathEdge) {
      // Main path
      this.ctx.beginPath();
      this.ctx.setLineDash([12, 18]);
      this.ctx.lineDashOffset = -((Date.now() / 30) % 30);
      this.ctx.moveTo(s.cx, s.cy);
      this.ctx.lineTo(t.cx, t.cy);
      this.ctx.strokeStyle = '#3b82f6';
      this.ctx.lineWidth = 5;
      this.ctx.stroke();
      this.ctx.setLineDash([]); // Reset
    } else {
      this.ctx.beginPath();
      this.ctx.moveTo(s.cx, s.cy);
      this.ctx.lineTo(t.cx, t.cy);
      
      const color = this.getTrafficColor(edge);
      this.ctx.strokeStyle = color;
      
      if (edge.isHighway) {
        this.ctx.lineWidth = 2.5;
        this.ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)'; // Slightly brighter for highways
      } else {
        this.ctx.lineWidth = 1.2;
      }

      if (isHovered) {
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth += 2;
      }
      this.ctx.stroke();
    }
    this.ctx.shadowBlur = 0;
  }

  drawMarker(nodeId, type) {
    const node = this.graph.nodes[nodeId];
    if (!node) return;
    const { cx, cy } = this.mapNodeToCanvas(node);

    this.ctx.beginPath();
    this.ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    this.ctx.fillStyle = type === 'start' ? '#10b981' : '#ef4444';
    this.ctx.strokeStyle = '#fff';
    this.ctx.lineWidth = 2;
    this.ctx.fill();
    this.ctx.stroke();

    // Pulse effect
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    this.ctx.strokeStyle = type === 'start' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)';
    this.ctx.lineWidth = 2;
    this.ctx.stroke();
  }
}

let landmarks = [];
const renderer = new MapRenderer('mapCanvas');

// ── App Lifecycle ──

async function initApp() {
  setLoaderStatus('Fetching road network...', 30);
  try {
    // Parallel fetch for speed
    const [graphRes, landmarkRes] = await Promise.all([
      fetch(`${API_BASE}/graph`),
      fetch(`${API_BASE}/landmarks`)
    ]);

    const graphData = await graphRes.json();
    setLoaderStatus('Parsing coordinates...', 60);
    renderer.setGraph(graphData);

    setLoaderStatus('Loading landmarks...', 90);
    landmarks = await landmarkRes.json();

    populatePOIList();
    renderer.render(); // Ensure labels show up immediately

    setLoaderStatus('Ready!', 100);
    setTimeout(() => {
      document.getElementById('loadingOverlay').classList.add('fade-out');
    }, 500);

    setupAutocomplete('sourceNode', 'sourceList');
    setupAutocomplete('destNode', 'destList');

  } catch (err) {
    console.error("Init failed:", err);
    setLoaderStatus('Connection Error. Check backend.', 0);
    showToast('Failed to connect to backend server', 'error');
  }
}

function setLoaderStatus(text, progress) {
  document.getElementById('loaderStatus').textContent = text;
  document.getElementById('loaderFill').style.width = `${progress}%`;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fas ${type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}" 
       style="color: ${type === 'error' ? '#ef4444' : '#3b82f6'}"></i>
    <span>${message}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 500);
  }, 3000);
}

// ── Sidebar Interactions ──

// Mode Toggle
window.setMode = (mode) => {
  renderer.setMode(mode);
  document.getElementById('modeRoute').classList.toggle('active', mode === 'route');
  document.getElementById('modeBlock').classList.toggle('active', mode === 'block');
  document.getElementById('routePanel').classList.toggle('hidden', mode !== 'route');
  document.getElementById('blockPanel').classList.toggle('hidden', mode !== 'block');
};

// Sidebar Collapse
document.getElementById('sidebarToggle').addEventListener('click', () => {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('collapsed');
  const icon = document.querySelector('#sidebarToggle i');
  icon.className = sidebar.classList.contains('collapsed') ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
  setTimeout(() => renderer.resize(), 400);
});

// Algo Card Selection
document.querySelectorAll('.algo-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.algo-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    card.querySelector('input').checked = true;
  });
});

// Swap Locations
document.getElementById('swapBtn').addEventListener('click', () => {
  const s = document.getElementById('sourceNode');
  const d = document.getElementById('destNode');
  [s.value, d.value] = [d.value, s.value];
});

// Autocomplete
function setupAutocomplete(inputId, listId) {
  const input = document.getElementById(inputId);
  const list = document.getElementById(listId);

  input.addEventListener('input', () => {
    const val = input.value.toLowerCase();
    list.innerHTML = '';
    if (!val) {
      list.style.display = 'none';
      return;
    }

    const matches = landmarks.filter(l => l.name.toLowerCase().includes(val)).slice(0, 5);
    if (matches.length > 0) {
      matches.forEach(m => {
        const item = document.createElement('div');
        item.className = 'autocomplete-item';
        item.textContent = m.name;
        item.onclick = () => {
          input.value = m.name;
          list.style.display = 'none';
        };
        list.appendChild(item);
      });
      list.style.display = 'block';
    } else {
      list.style.display = 'none';
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target !== input) list.style.display = 'none';
  });
}

// ── POI Sidebar Logic ──

function populatePOIList() {
  const container = document.getElementById('poiList');
  if (!container) return;
  container.innerHTML = '';

  // Sort by name for the sidebar
  const sorted = [...landmarks].sort((a, b) => a.name.localeCompare(b.name));

  sorted.forEach(lm => {
    const item = document.createElement('div');
    item.className = 'poi-item';
    item.innerHTML = `
      <div class="poi-item-icon"><i class="fas fa-location-dot"></i></div>
      <div class="poi-item-name">${lm.name}</div>
    `;
    item.onclick = () => flyToLandmark(lm);
    container.appendChild(item);
  });
}

function flyToLandmark(lm) {
  // Center on landmark and zoom in
  const rect = renderer.canvas.getBoundingClientRect();
  const centerX = rect.width / 2;
  const centerY = rect.height / 2;

  // Set zoom level
  renderer.zoom = 1200;

  // Calculate pan to center the point
  // We want: (lm.lon - minX) * zoom + panX = centerX
  // panX = centerX - (lm.lon - minX) * zoom
  renderer.panX = centerX - (lm.lon - renderer.minX) * renderer.zoom;
  renderer.panY = centerY - (lm.lat - renderer.minY) * renderer.zoom;

  renderer.render();
  showToast(`Navigated to ${lm.name}`);

  // Update origin/dest if needed
  const sourceIn = document.getElementById('sourceNode');
  const destIn = document.getElementById('destNode');
  if (!sourceIn.value) sourceIn.value = lm.name;
  else if (!destIn.value) destIn.value = lm.name;
}

// ── Map Actions ──

// Find Route
document.getElementById('btnFindRoute').addEventListener('click', async () => {
  const start = document.getElementById('sourceNode').value;
  const end = document.getElementById('destNode').value;

  if (!start || !end) {
    showToast('Please specify both origin and destination', 'error');
    return;
  }

  const algo = document.querySelector('input[name="algorithm"]:checked').value;
  const prefs = {
    avoidToll: document.getElementById('prefAvoidToll').checked,
    avoidHighway: document.getElementById('prefAvoidHighway').checked
  };

  updateStats('--', '--', '--', 'Computing...', 'status-computing');

  try {
    const res = await fetch(`${API_BASE}/path`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: start,
        destination: end,
        algorithm: algo,
        preferences: prefs
      })
    });

    if (!res.ok) throw new Error("Path not found");

    const data = await res.json();
    renderer.setPath(data.path);
    updateStats(`${data.distance} km`, `${data.time} min`, data.path.length - 1, 'Success', 'status-ready');
    updateRouteLog(data.trace, data.algorithm_used);
    
    const algoDisplay = data.algorithm_used.toUpperCase();
    showToast(`Optimal route found via ${algoDisplay}${algo === 'auto' ? ' (Auto-selected)' : ''}`);

  } catch (err) {
    console.error(err);
    renderer.setPath(null);
    updateStats('--', '--', '--', 'No Route Found', 'status-error');
    updateRouteLog([], '');
    showToast('Could not find a path between these locations', 'error');
  }
});

function updateRouteLog(trace, algo) {
  const container = document.getElementById('routeLog');
  const section = document.getElementById('logSection');
  if (!container || !section) return;

  if (!trace || trace.length === 0) {
    section.classList.add('hidden');
    container.innerHTML = '<div class="log-placeholder">Compute a route to see trace...</div>';
    return;
  }

  section.classList.remove('hidden');
  container.innerHTML = '';
  
  // Show first 7 and last 7 if too long
  const displayTrace = trace.length > 15 ? [...trace.slice(0, 7), '...', ...trace.slice(-7)] : trace;

  displayTrace.forEach((nodeId, index) => {
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    
    if (nodeId === '...') {
      entry.innerHTML = '<div class="log-placeholder" style="padding: 0; width: 100%">... skipped nodes ...</div>';
    } else {
      const node = renderer.graph.nodes[nodeId];
      const label = node ? (node.label || nodeId) : nodeId;
      entry.innerHTML = `
        <div class="log-entry-icon"><i class="fas fa-location-crosshairs"></i></div>
        <div class="log-entry-text">${index === 0 ? 'Start:' : (index === displayTrace.length - 1 ? 'End:' : 'Via:')} ${label}</div>
        <div class="log-entry-val">#${nodeId}</div>
      `;
    }
    container.appendChild(entry);
  });
}

function updateStats(dist, time, hops, status, statusClass) {
  document.getElementById('statDistance').textContent = dist;
  document.getElementById('statTime').textContent = time;
  document.getElementById('statHops').textContent = hops;
  const statusEl = document.getElementById('statStatus');
  statusEl.textContent = status;
  statusEl.className = `stat-val ${statusClass}`;
}

// Map Controls
document.getElementById('btnZoomIn').addEventListener('click', () => {
  renderer.zoom *= 1.2;
  renderer.render();
});
document.getElementById('btnZoomOut').addEventListener('click', () => {
  renderer.zoom /= 1.2;
  renderer.render();
});
document.getElementById('btnFitMap').addEventListener('click', () => {
  renderer.fitToScreen();
});

// Simulation
document.getElementById('btnSimulateTraffic').addEventListener('click', async () => {
  try {
    const res = await fetch(`${API_BASE}/simulate_traffic`, { method: 'POST' });
    const graphData = await res.json();
    renderer.setGraph(graphData);
    showToast('Traffic conditions updated');
    if (renderer.path) document.getElementById('btnFindRoute').click();
  } catch (err) {
    showToast('Simulation failed', 'error');
  }
});

document.getElementById('btnReset').addEventListener('click', async () => {
  try {
    const res = await fetch(`${API_BASE}/reset`, { method: 'POST' });
    const graphData = await res.json();
    renderer.setGraph(graphData);
    renderer.setPath(null);
    updateStats('--', '--', '--', 'Ready', 'status-ready');
    document.getElementById('sourceNode').value = '';
    document.getElementById('destNode').value = '';
    showToast('System reset successfully');
  } catch (err) {
    showToast('Reset failed', 'error');
  }
});

// Start the app
initApp();
