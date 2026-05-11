# Skill Guide — Smart Route Planner (AI Navigation System)

A focused reference of every concept, algorithm, and technique you need to master for this project.

---

## 🧠 1. Graph Theory Fundamentals

### What is a Graph?
A graph `G = (V, E)` where:
- `V` = set of **vertices** (nodes) → intersections, cities, waypoints
- `E` = set of **edges** (connections) → roads between nodes
- Edges can be **directed** (one-way) or **undirected** (two-way)
- Edges can be **weighted** (cost, distance, time)

### Types of Graphs Used in Navigation
| Type | Description | When to Use |
|------|-------------|-------------|
| Weighted Directed Graph | Edges have cost + direction | One-way streets, asymmetric distances |
| Weighted Undirected Graph | Edges have cost, bidirectional | Simple road networks |
| DAG | Directed Acyclic Graph | No loops/cycles |

### Key Terminology
- **Degree**: Number of edges connected to a node
- **Path**: Sequence of nodes connected by edges
- **Shortest Path**: Path with minimum total edge weight
- **Adjacency List**: Dictionary of node → list of (neighbor, weight) pairs
- **Adjacency Matrix**: 2D grid where `M[i][j]` = weight of edge i→j

---

## 🔁 2. Graph Representation in Python

```python
import networkx as nx

# Create directed weighted graph
G = nx.DiGraph()

# Add nodes
G.add_node("A", pos=(0, 0))
G.add_node("B", pos=(1, 2))

# Add edges with weight
G.add_edge("A", "B", weight=5, distance=3.5, speed=60)
G.add_edge("B", "C", weight=3, distance=2.0, speed=80)

# Get neighbors
for neighbor, attrs in G["A"].items():
    print(neighbor, attrs["weight"])
```

---

## 🗺️ 3. Dijkstra's Algorithm

### Concept
Greedily expands the closest unvisited node. Guarantees shortest path in graphs with **non-negative weights**.

### Step-by-Step
```
Graph: A --4-- B --2-- C
        \              /
         ----7---------

Dijkstra from A to C:
1. dist = {A:0, B:∞, C:∞}
2. Visit A → update B=4, C=7
3. Visit B (dist=4) → update C = 4+2 = 6 (better!)
4. Visit C (dist=6) → done
Result: A → B → C with cost 6
```

### Python Implementation
```python
import heapq

def dijkstra(graph, start, end):
    dist = {node: float('inf') for node in graph}
    dist[start] = 0
    prev = {node: None for node in graph}
    pq = [(0, start)]  # (distance, node)

    while pq:
        curr_dist, u = heapq.heappop(pq)

        if curr_dist > dist[u]:
            continue  # stale entry

        for v, weight in graph[u].items():
            new_dist = dist[u] + weight
            if new_dist < dist[v]:
                dist[v] = new_dist
                prev[v] = u
                heapq.heappush(pq, (new_dist, v))

    # Reconstruct path
    path, node = [], end
    while node:
        path.append(node)
        node = prev[node]
    return path[::-1], dist[end]
```

**Time Complexity**: O((V + E) log V)  
**Space Complexity**: O(V)

---

## ⭐ 4. A* Algorithm

### Concept
Like Dijkstra, but uses a **heuristic** `h(v)` (estimated cost from v to destination) to guide the search. Much faster in practice for geographic problems.

### Formula
```
f(v) = g(v) + h(v)
where:
  g(v) = actual cost from start to v
  h(v) = estimated cost from v to destination (heuristic)
```

### Heuristic for Navigation
```python
import math

def euclidean_heuristic(node, goal, positions):
    x1, y1 = positions[node]
    x2, y2 = positions[goal]
    return math.sqrt((x2 - x1)**2 + (y2 - y1)**2)

def haversine(lat1, lon1, lat2, lon2):
    R = 6371  # Earth radius in km
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
```

### A* vs Dijkstra
| Feature | Dijkstra | A* |
|---------|----------|----|
| Heuristic | None | Yes (informed) |
| Optimality | Always optimal | Optimal if h is admissible |
| Speed | Slower | Faster in practice |
| Use case | All shortest paths | Single source → destination |

---

## 🚦 5. Traffic & Dynamic Weights

### Congestion Modelling
```python
CONGESTION_LEVELS = {
    "FREE":     0.00,
    "LIGHT":    0.15,
    "MODERATE": 0.40,
    "HEAVY":    0.70,
    "BLOCKED":  1.00
}

def compute_weight(distance_km, speed_kmph, congestion):
    effective_speed = speed_kmph * (1 - congestion)
    if effective_speed <= 0:
        return float('inf')  # road is blocked
    return distance_km / effective_speed  # time in hours
```

### Dynamic Recalculation
```python
def update_traffic(G, edge, new_congestion):
    u, v = edge
    G[u][v]['congestion'] = new_congestion
    old_weight = G[u][v]['weight']
    new_weight = compute_weight(
        G[u][v]['distance'],
        G[u][v]['speed'],
        new_congestion
    )
    G[u][v]['weight'] = new_weight

    # Trigger rerouting if significant change
    if abs(new_weight - old_weight) / old_weight > 0.2:
        return True  # signal recalculation needed
    return False
```

---

## 🖥️ 6. Visualization with Tkinter

```python
import tkinter as tk
import networkx as nx

def draw_graph(canvas, G, pos, path=None):
    canvas.delete("all")

    # Draw edges
    for u, v in G.edges():
        x1, y1 = pos[u]
        x2, y2 = pos[v]
        color = "red" if path and (u, v) in zip(path, path[1:]) else "gray"
        canvas.create_line(x1, y1, x2, y2, fill=color, width=2)

    # Draw nodes
    for node, (x, y) in pos.items():
        fill = "lime" if path and node in path else "white"
        canvas.create_oval(x-15, y-15, x+15, y+15, fill=fill, outline="black")
        canvas.create_text(x, y, text=node, font=("Arial", 10, "bold"))
```

---

## 🌐 7. Visualization with HTML Canvas (Web)

```javascript
function drawPath(ctx, nodes, path, edges) {
    // Draw all edges first
    edges.forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(nodes[a].x, nodes[a].y);
        ctx.lineTo(nodes[b].x, nodes[b].y);
        ctx.strokeStyle = '#555';
        ctx.stroke();
    });

    // Draw highlighted path
    for (let i = 0; i < path.length - 1; i++) {
        const a = nodes[path[i]], b = nodes[path[i+1]];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = 4;
        ctx.stroke();
    }
}
```

---

## 📦 8. NetworkX Cheat Sheet

```python
import networkx as nx

G = nx.DiGraph()
G.add_weighted_edges_from([('A','B',3), ('B','C',2)])

# Built-in shortest path
path = nx.dijkstra_path(G, 'A', 'C', weight='weight')
length = nx.dijkstra_path_length(G, 'A', 'C', weight='weight')

# A* with heuristic
path = nx.astar_path(G, 'A', 'C', heuristic=my_heuristic, weight='weight')

# Check connectivity
nx.is_connected(G.to_undirected())

# Get all edges
list(G.edges(data=True))

# Modify weight
G['A']['B']['weight'] = 10
```

---

## ✅ 9. Demo Checklist

Before submission, verify:

- [ ] Graph with ≥ 10 nodes loads correctly
- [ ] Dijkstra produces correct shortest path
- [ ] A* produces correct fastest path
- [ ] Traffic overlay color-codes edges by congestion
- [ ] Blocking an edge triggers automatic rerouting
- [ ] Source and destination can be changed interactively
- [ ] Stats panel shows: distance, time, nodes visited, algorithm
- [ ] Application runs without errors from a clean install
- [ ] Soft copy of report is ready (PDF)

---

## 📚 10. Quick Reference — Complexity Table

| Algorithm | Time | Space | Graph Type |
|-----------|------|-------|------------|
| BFS | O(V + E) | O(V) | Unweighted |
| DFS | O(V + E) | O(V) | Traversal |
| Dijkstra | O((V+E) log V) | O(V) | Non-negative weights |
| A* | O(E log V) | O(V) | With heuristic |
| Bellman-Ford | O(VE) | O(V) | Negative weights |
| Floyd-Warshall | O(V³) | O(V²) | All pairs |

---

*Prepared for: Integrated Projects on AI and Algorithmic Design — May 2026*
