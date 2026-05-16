# Core Pathfinding Flowchart

```mermaid
flowchart TD
    classDef frontend fill:#1E293B,stroke:#3B82F6,stroke-width:2px,color:#FFF,rx:8px,ry:8px
    classDef backend fill:#0F172A,stroke:#10B981,stroke-width:2px,color:#FFF,rx:8px,ry:8px

    subgraph "1. User Interaction (Frontend)"
        Input[User inputs Origin & Destination]:::frontend
        Click[Clicks 'Analyze Intelligence']:::frontend
        Input --> Click
    end

    subgraph "2. API Layer (Backend)"
        API[POST /api/path Request]:::backend
        Click --> API
    end

    subgraph "3. Intelligence Core (graph_engine.py)"
        Dispatch[Pathfinding Dispatcher]:::backend
        AStar[A* Search]:::backend
        Dijkstra[Dijkstra Search]:::backend
        BFS[BFS Search]:::backend
        
        API --> Dispatch
        Dispatch --> AStar
        Dispatch --> Dijkstra
        Dispatch --> BFS
    end

    subgraph "4. Response & Rendering"
        Result[Algorithm Returns Shortest Path]:::backend
        Render[Leaflet Maps Draws Route Polyline]:::frontend
        
        AStar --> Result
        Dijkstra --> Result
        BFS --> Result
        Result --> Render
    end
```
