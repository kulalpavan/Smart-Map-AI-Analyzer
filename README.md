# Smart AI Map Analyzer (Karnataka Navigator Tactical Unit)

An advanced, AI-powered Geographic Information System (GIS) and logistics dashboard built to dynamically calculate optimal travel routes across Karnataka, India. The application features real-world road networks, live traffic simulation, advanced pathfinding algorithms, and a conversational Tactical AI assistant.

---

## 💻 Tech Stack

### Backend
* **Python 3**: Core backend programming language.
* **FastAPI & Uvicorn**: High-performance asynchronous web framework used to expose REST API endpoints.
* **NetworkX**: Core library used for graph theoretical modeling, routing, and algorithm execution.
* **OSMnx**: Geospatial library used to fetch, construct, and cache real-world road network data directly from OpenStreetMap.

### Frontend
* **Vanilla JavaScript (ES6+)**: Handles all application logic, API communication, canvas drawing, and chatbot interactions without heavy frameworks.
* **HTML5 & CSS3**: Custom-built, highly aesthetic "Mission Control" glassmorphism UI.
* **Leaflet.js**: Used for the interactive base map rendering and geographical viewport management.
* **HTML2PDF.js**: Powers the automatic generation of downloadable logistical PDF reports.

---

## 🧠 Algorithms & Intelligence

The engine is built on robust graph-theory algorithms. The road network is modeled as a Directed Graph, where intersections are **Nodes** and road segments are **Edges**. Edge weights are dynamically calculated using physical distance, speed limits, toll road status, highway classification, and simulated live traffic congestion.

### 1. A* (A-Star) Heuristic Search
A* is a highly efficient pathfinding algorithm. It uses a geographical heuristic (Euclidean distance between the current node and the target) to aggressively prune paths heading in the wrong direction. 
* **Use Case**: Provides near-instantaneous routing with incredibly low computational overhead.

### 2. Dijkstra's Algorithm
Dijkstra's is an exhaustive mathematical search algorithm. It systematically expands outward in all directions, evaluating every possible road combination based purely on the real-world weight (travel time) without geographical bias.
* **Use Case**: Guaranteed to find the absolute mathematically optimal route, particularly useful when road topology is highly complex and heuristics might fail.

### 3. Breadth-First Search (BFS)
BFS is an unweighted topology sweep algorithm. It explores the network equally in all directions based on the number of "hops" (intersections) rather than physical distance or speed limits.
* **Use Case**: Useful for analyzing raw network connectivity and shortest-hop routing.

### 4. Auto-Algorithm Engine
When the user selects **Auto**, the system runs a background performance benchmark. It simultaneously computes the route using both A* and Dijkstra, then compares execution time and physical route equivalence. It dynamically selects the best algorithm, typically favoring A* for speed unless Dijkstra discovers a mathematically superior hidden route.

---

## ⚙️ How It Works

1. **Graph Construction & Initialization**: When the backend server boots, it either downloads live OpenStreetMap data for Karnataka or loads a highly optimized cached `.pkl` file. It then parses road classifications (motorways, trunks, primary), toll road statuses, and speed limits into edge attributes.
2. **User Interaction**: Users can interact with the system via three methods:
   * **Map Clicking**: Clicking locations directly on the map.
   * **Manual Input**: Using the autocomplete search fields.
   * **Tactical AI Chatbot**: Users can ask natural language questions (e.g., *"What is the distance between Mangalore and Udupi?"*). The bot features short-term memory to handle follow-up queries (e.g., *"What about to Mysore?"*).
3. **Dynamic Weighting**: If the user checks "Avoid Tolls" or "Avoid Highways", the backend dynamically penalizes those specific edges with infinite weight (`float('inf')`), mathematically forcing the algorithms to route around them.
4. **Traffic Simulation**: Users can inject simulated traffic, which dynamically increases the congestion multiplier on random edges. The pathfinding algorithms instantly adapt, routing around heavy traffic bottlenecks.
5. **Rendering & Reporting**: The optimal path coordinates are returned to the frontend. The path is drawn via a highly optimized, high-performance HTML5 `<canvas>` layer superimposed perfectly over the Leaflet map. Finally, the user can download an auto-generated PDF report outlining the route's analytics.

---

## 🚀 Setup & Execution

1. Navigate to the `backend` directory.
2. Ensure dependencies are installed (e.g., `pip install fastapi uvicorn networkx osmnx pydantic`).
3. Run the backend server: 
   ```bash
   uvicorn main:app --reload
   ```
4. Open your browser and navigate to `http://localhost:8000`. The FastAPI backend will automatically serve the frontend interface.
