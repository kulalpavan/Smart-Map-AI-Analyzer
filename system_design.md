# System Design — Smart Route Planner (AI Navigation System)

## Overview

The Smart Route Planner is an AI-powered navigation system that computes and visually demonstrates the shortest or fastest route between locations. It dynamically adapts to changing conditions (traffic, road closures, user preferences) and communicates decision-making clearly through visual overlays.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     Presentation Layer                   │
│         (Map Canvas + Route Overlay + Control Panel)    │
└─────────────────┬───────────────────────────────────────┘
                  │
┌─────────────────▼───────────────────────────────────────┐
│                    Application Layer                     │
│   Route Engine  │  Traffic Simulator  │  Preference UI  │
└────────┬────────┴──────────┬──────────┴────────┬────────┘
         │                   │                   │
┌────────▼───────────────────▼───────────────────▼────────┐
│                       Core AI Layer                      │
│    Graph Engine (NetworkX)  │  Pathfinding Algorithms    │
│    Dijkstra / A* / BFS      │  Weight Calculator         │
└────────────────────────────┬────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────┐
│                       Data Layer                         │
│     Graph Store (adjacency list)  │  Traffic State DB   │
└─────────────────────────────────────────────────────────┘
```

---

## Components

### 1. Graph Engine
- Represents the road network as a **weighted directed graph** using `NetworkX`
- Nodes = Intersections / Waypoints
- Edges = Roads with attributes: `distance`, `speed_limit`, `current_traffic`, `road_type`
- Edge weight formula:  
  `weight = distance / effective_speed`  
  where `effective_speed = speed_limit × (1 - congestion_factor)`

### 2. Pathfinding Module
| Algorithm | Use Case | Complexity |
|-----------|----------|------------|
| Dijkstra's | Shortest distance, dense graphs | O((V + E) log V) |
| A* Search | Fastest route with heuristic | O(E log V) |
| BFS | Unweighted graph traversal | O(V + E) |

- **Default**: A* with haversine distance heuristic for geo-coordinates
- **Fallback**: Dijkstra when no heuristic is available
- Mode toggling via user preference

### 3. Traffic Simulation Module
- Generates real-time traffic conditions (simulated or API-fed)
- Congestion levels: `LOW (0.1)`, `MEDIUM (0.4)`, `HIGH (0.7)`, `BLOCKED (1.0)`
- Triggers **path recalculation** when an edge weight changes by >20%
- Dynamic event injection: road closures, accidents, diversions

### 4. Preference Engine
- User inputs: `Avoid Highways`, `Prefer Scenic`, `Minimize Toll`, `Fastest`, `Shortest`
- Adjusts edge weights pre-computation based on penalty multipliers
- Persists session preferences

### 5. Visualization Layer
- Canvas/SVG map rendering with node and edge overlays
- Highlighted path with animated direction arrows
- Color-coded traffic: Green → Yellow → Orange → Red
- Side panel showing: total distance, estimated time, number of hops, algorithm used
- Step-by-step route log

---

## Data Flow

```
User sets Source + Destination + Preferences
          │
          ▼
Traffic Module applies current congestion weights to graph
          │
          ▼
Pathfinding Algorithm computes optimal route
          │
          ▼
Visualization Layer renders path, stats, and decision trace
          │
          ▼
[Condition Change Detected] → Recalculate → Re-render
```

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Language | Python 3.10+ |
| Graph Library | NetworkX |
| UI (Desktop) | Tkinter / PyGame |
| UI (Web) | HTML5 Canvas + Vanilla JS or React |
| Visualization | Matplotlib (static), Canvas API (interactive) |
| Optional Map | Folium / Leaflet.js for geo-mapped routes |
| Data Format | JSON adjacency list or OSM (OpenStreetMap) data |

---

## Scalability Considerations

- For demo purposes: pre-defined city graph with 15–50 nodes
- For production: integrate OSM data via `osmnx` library, scale to real maps
- Algorithm switching based on graph size (BFS for small, A* for large)
- Async recalculation using Python `threading` or JS `Web Workers`

---

## Failure Modes & Handling

| Failure | Response |
|---------|----------|
| No path exists | Show "Route unavailable" with last valid state |
| All edges blocked | Highlight blocked segments, suggest alternative start |
| Invalid node input | Validate and prompt user |
| Computation timeout | Fall back to BFS, notify user |

---

## Assessment Criteria Alignment

| Criterion | Implementation |
|-----------|---------------|
| Technical accuracy | Correct Dijkstra/A* implementation with weight model |
| Algorithmic efficiency | O(E log V) with priority queue |
| Visual demonstration | Real-time animated path with traffic overlay |
| Dynamic updates | Live recalculation on condition change |
