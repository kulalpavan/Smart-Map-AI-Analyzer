# Specification Sheet — Smart Route Planner (AI Navigation System)

**Course**: Integrated Projects on AI and Algorithmic Design  
**Project Title**: Smart Route Planner — AI Navigation System  
**Team Size**: Up to 4 members  
**Deadline**: 2nd Week of May 2026  
**Assessment**: Technical Accuracy + Algorithmic Efficiency  

---

## 1. Project Objective

Design and implement an AI system that:
- Finds the **shortest or fastest route** between any two locations in a graph
- **Visually demonstrates** the route selection process (step-by-step or animated)
- Adapts the path **dynamically** when traffic, distance, or user preferences change

---

## 2. Functional Requirements

### 2.1 Core Features

| ID | Feature | Priority | Description |
|----|---------|----------|-------------|
| F01 | Graph Input | High | Load or define a road network as a weighted graph |
| F02 | Source/Destination Selection | High | User selects start and end nodes |
| F03 | Shortest Path (Dijkstra) | High | Compute minimum distance route |
| F04 | Fastest Path (A*) | High | Compute minimum time route using heuristic |
| F05 | Route Visualization | High | Display computed route highlighted on map/graph |
| F06 | Traffic Layer | High | Apply congestion weights to edges dynamically |
| F07 | Dynamic Recalculation | High | Recompute route when conditions change |
| F08 | User Preferences | Medium | Options: fastest/shortest, avoid toll, avoid highway |
| F09 | Step-by-Step Trace | Medium | Show algorithm decision at each node |
| F10 | Route Stats Display | Medium | Distance, time, hops, algorithm used |
| F11 | Road Closure Simulation | Medium | Block an edge and trigger rerouting |
| F12 | Alternative Routes | Low | Show top-2 or top-3 alternative paths |
| F13 | Real Map Integration | Low | Use OSM/Folium for real geographic data |

### 2.2 User Interface Requirements

| ID | Requirement |
|----|-------------|
| UI01 | Interactive map/graph canvas with clickable nodes |
| UI02 | Color-coded traffic visualization (green/yellow/orange/red) |
| UI03 | Animated path rendering showing route direction |
| UI04 | Control panel: algorithm selector, preference toggles, simulate buttons |
| UI05 | Stats panel: ETA, total distance, path nodes |
| UI06 | Route log/trace panel (optional, academic demonstration) |

---

## 3. Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| Performance | Route computed within 500ms for graphs ≤ 200 nodes |
| Accuracy | Path must be provably optimal (validated against brute-force for small graphs) |
| Usability | Demo operable by non-technical evaluators |
| Portability | Runs on Windows/macOS/Linux with Python 3.10+ |
| Visual Clarity | Minimum 720p canvas resolution; accessible color contrast |

---

## 4. Algorithm Specification

### 4.1 Dijkstra's Algorithm

```
Input:  Graph G(V, E), source node s, destination node d
Output: Optimal path P, total weight W

1. Initialize dist[v] = ∞ for all v; dist[s] = 0
2. Priority queue Q = {(0, s)}
3. While Q not empty:
   a. Pop node u with minimum dist
   b. For each neighbor v of u:
      - new_dist = dist[u] + weight(u, v)
      - If new_dist < dist[v]:
          dist[v] = new_dist
          prev[v] = u
          Push (new_dist, v) to Q
4. Reconstruct path from prev[] starting at d
```

**Time Complexity**: O((V + E) log V)  
**Space Complexity**: O(V)

### 4.2 A* Algorithm

```
Input:  Graph G(V, E), source s, destination d, heuristic h(v)
Output: Optimal path P

1. Open set = {s}; f(s) = h(s)
2. g(s) = 0; g(v) = ∞ for all other v
3. While open set not empty:
   a. Pop u with minimum f(u) = g(u) + h(u)
   b. If u == d: reconstruct and return path
   c. For each neighbor v:
      - tentative_g = g(u) + weight(u, v)
      - If tentative_g < g(v):
          g(v) = tentative_g
          f(v) = g(v) + h(v)
          prev[v] = u
          Add v to open set if not present
```

**Heuristic**: Euclidean or Haversine distance to destination  
**Time Complexity**: O(E log V) in best case

### 4.3 Edge Weight Model

```
weight(u, v) = distance(u, v) / effective_speed(u, v)

effective_speed = base_speed × (1 - congestion_factor)

congestion_factor:
  - FREE_FLOW:  0.00
  - LIGHT:      0.15
  - MODERATE:   0.40
  - HEAVY:      0.70
  - BLOCKED:    1.00 (edge removed from graph)
```

---

## 5. Data Model

### Node Schema
```json
{
  "id": "A",
  "label": "City Hall",
  "x": 120,
  "y": 240,
  "type": "intersection | landmark | depot"
}
```

### Edge Schema
```json
{
  "from": "A",
  "to": "B",
  "distance_km": 3.5,
  "speed_limit_kmph": 60,
  "road_type": "highway | urban | scenic",
  "toll": false,
  "congestion": 0.3
}
```

---

## 6. Deliverables

| # | Deliverable | Format |
|---|-------------|--------|
| 1 | Working Python application | `.py` or Jupyter Notebook |
| 2 | UI demonstrating route selection | Tkinter / Web / PyGame |
| 3 | System Design document | `system_design.md` |
| 4 | Specification Sheet | `spec_sheet.md` |
| 5 | Soft copy of project report | PDF submitted at demo |
| 6 | Live demo with dynamic conditions | Real-time during assessment |

---

## 7. Test Cases

| Test | Input | Expected Output |
|------|-------|-----------------|
| TC01 | Simple 5-node graph, no traffic | Correct shortest path |
| TC02 | Block shortest-path edge | System reroutes to next best |
| TC03 | Heavy traffic on all direct edges | System uses longer but faster time-route |
| TC04 | Source == Destination | Returns empty path, distance = 0 |
| TC05 | Disconnected graph (no path) | "No route available" message |
| TC06 | Preference: avoid toll | Path excludes all toll edges |

---

## 8. Libraries & Setup

```bash
# Required Python libraries
pip install networkx matplotlib tkinter

# Optional for web/geo visualization
pip install folium osmnx

# Run the application
python main.py
```

---

## 9. Assessment Rubric (Inferred)

| Criteria | Max Marks (Estimated) | Notes |
|----------|-----------------------|-------|
| Correct algorithm implementation | 30 | Dijkstra + A* both working |
| Visual demonstration quality | 25 | Clear, interactive, animated |
| Dynamic updates / rerouting | 20 | Live response to condition change |
| Code quality & structure | 15 | Modular, commented, well-organized |
| Report & documentation | 10 | Clear spec, design, and test cases |
