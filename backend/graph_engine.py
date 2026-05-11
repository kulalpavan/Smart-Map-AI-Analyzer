import networkx as nx
import osmnx as ox
import math
import random
import os
import re

# Mangalore known landmarks with coordinates for reliability
MANGALORE_LANDMARKS = {
    "Mangalore Airport": (12.9612, 74.8901),
    "Kadri Park": (12.8891, 74.8562),
    "Kudroli Gokarnath Temple": (12.8775, 74.8364),
    "Tannirbhavi Beach": (12.8942, 74.8119),
    "Panambur Beach": (12.9467, 74.8214),
    "Sultan Battery": (12.8858, 74.8256),
    "St Aloysius College": (12.8724, 74.8453),
    "Wenlock Hospital": (12.8665, 74.8424),
    "Mangalore Central Railway Station": (12.8643, 74.8427),
    "Bejai Church": (12.8876, 74.8445),
    "Lalbagh": (12.8835, 74.8425),
    "Hampankatta": (12.8687, 74.8422),
    "Bunts Hostel": (12.8767, 74.8465),
    "KMC Hospital": (12.8778, 74.8475),
    "KSRTC Bus Stand Mangalore": (12.8875, 74.8405),
    "City Centre Mall Mangalore": (12.8719, 74.8436),
    "Forum Fiza Mall": (12.8615, 74.8375),
    "Pilikula Biological Park": (12.9288, 74.8961),
    "Kuntikan": (12.9032, 74.8512),
    "Kottara Chowki": (12.9124, 74.8465),
    "Bondel": (12.9192, 74.8698),
    "Kavoor": (12.9245, 74.8587),
    "Kankanady": (12.8665, 74.8565),
    "Pandeshwar": (12.8592, 74.8398),
    "Surathkal": (13.0084, 74.7952),
    "Ullal": (12.8052, 74.8512),
    "Deralakatte": (12.8124, 74.8912),
    "Urwa": (12.8845, 74.8298),
    "Bunder": (12.8654, 74.8321),
    "Valencia": (12.8585, 74.8524),
    "Jeppu": (12.8485, 74.8452),
    "Sahyadri College": (12.8665, 74.9250),
    "State Bank": (12.8660, 74.8400),
    "Central Market": (12.8685, 74.8410),
    "Jyothi Circle": (12.8732, 74.8455),
    "Ladyhill Circle": (12.8885, 74.8355)
}

class GraphEngine:
    def __init__(self):
        self.G = nx.DiGraph()
        self._blocked_edges = set()  # track manually blocked edges
        self._setup_graph()

    def _setup_graph(self):
        import pickle
        cache_file = os.path.join(os.path.dirname(__file__), "mangalore.pkl")
        if os.path.exists(cache_file):
            print("Loading Mangalore graph from cache...")
            with open(cache_file, 'rb') as f:
                self.G = pickle.load(f)
            print("Loaded successfully.")
        else:
            print("Downloading Mangalore road network from OSM...")
            G_multi = ox.graph_from_point((12.9141, 74.8560), dist=10000, network_type="drive")
            self.G = nx.DiGraph(G_multi)
            with open(cache_file, 'wb') as f:
                pickle.dump(self.G, f)
            print("Graph downloaded and cached.")

        # Ensure all edges have distance, speed, etc.
        for u, v, data in self.G.edges(data=True):
            length = data.get('length', 100)
            if isinstance(length, list): length = length[0]
            try:
                data['distance'] = float(length) / 1000.0
            except:
                data['distance'] = 0.1

            speed = data.get('maxspeed', '50')
            if isinstance(speed, list):
                speed = speed[0]
            try:
                s_val = re.findall(r'\d+', str(speed))
                data['speedLimit'] = float(s_val[0]) if s_val else 50.0
            except:
                data['speedLimit'] = 50.0

            highway = data.get('highway', '')
            if isinstance(highway, list): highway = highway[0] if highway else ''
            data['isHighway'] = 'motorway' in str(highway) or 'trunk' in str(highway)
            data['isToll'] = False
            if 'congestion' not in data:
                data['congestion'] = 0.0
            data['blocked'] = False

    def get_graph_data(self):
        nodes = {}
        for n, data in self.G.nodes(data=True):
            nodes[str(n)] = {
                'x': float(data.get('x', 0)),
                'y': float(data.get('y', 0)),
                'label': str(n)
            }

        edges = []
        for u, v, data in self.G.edges(data=True):
            edges.append({
                'source': str(u),
                'target': str(v),
                'distance': data.get('distance', 0.1),
                'speedLimit': data.get('speedLimit', 50.0),
                'isHighway': data.get('isHighway', False),
                'isToll': data.get('isToll', False),
                'congestion': data.get('congestion', 0.0),
                'blocked': data.get('blocked', False)
            })
        return {'nodes': nodes, 'edges': edges}

    def simulate_traffic(self):
        for u, v, data in self.G.edges(data=True):
            if data.get('blocked', False):
                continue  # keep blocked edges blocked
            if random.random() < 0.07:
                data['congestion'] = round(random.uniform(0.4, 1.0), 2)
            elif random.random() < 0.15:
                data['congestion'] = round(random.uniform(0.1, 0.4), 2)
            else:
                data['congestion'] = 0.0

    def reset_traffic(self):
        for u, v, data in self.G.edges(data=True):
            data['congestion'] = 0.0
            data['blocked'] = False
        self._blocked_edges.clear()

    def block_edge(self, source, target):
        try:
            u, v = int(source), int(target)
        except:
            u, v = source, target

        if self.G.has_edge(u, v):
            self.G[u][v]['congestion'] = 1.0
            self.G[u][v]['blocked'] = True
        if self.G.has_edge(v, u):
            self.G[v][u]['congestion'] = 1.0
            self.G[v][u]['blocked'] = True
        self._blocked_edges.add((str(u), str(v)))

    def _get_weight(self, u, v, prefs):
        data = self.G[u][v]

        if data.get('blocked', False) or data.get('congestion', 0) >= 1.0:
            return float('inf')

        if prefs.get('avoidToll') and data.get('isToll', False):
            return float('inf')

        if prefs.get('avoidHighway') and data.get('isHighway', False):
            return float('inf')

        effective_speed = data.get('speedLimit', 50) * (1 - data.get('congestion', 0))
        if effective_speed <= 0:
            return float('inf')

        return data.get('distance', 0.1) / effective_speed

    def get_node(self, place_str):
        """Resolve a place name or node ID to a graph node ID string."""
        # Try direct integer node ID
        try:
            node_id = int(place_str)
            if node_id in self.G:
                return str(node_id)
        except:
            pass

        # Check hardcoded landmarks first
        if place_str in MANGALORE_LANDMARKS:
            lat, lon = MANGALORE_LANDMARKS[place_str]
            node = ox.distance.nearest_nodes(self.G, X=lon, Y=lat)
            return str(node)

        # Try geocoding with variations
        queries = [
            f"{place_str}, Mangaluru, India",
            f"{place_str}, Mangalore, Karnataka",
            f"{place_str}, Mangalore",
            place_str
        ]

        for query in queries:
            try:
                lat, lon = ox.geocode(query)
                node = ox.distance.nearest_nodes(self.G, X=lon, Y=lat)
                
                # Basic validation: ensure the node is within reasonable distance
                n_data = self.G.nodes[node]
                dist = math.sqrt((n_data['x'] - lon)**2 + (n_data['y'] - lat)**2)
                if dist < 0.1: # Within ~11km
                    return str(node)
                else:
                    print(f"Geocode for '{query}' is too far: {dist}")
            except Exception as e:
                continue
        
        print(f"All geocoding attempts failed for '{place_str}'")
        return None

    def get_landmarks(self):
        result = []
        for name, (lat, lon) in MANGALORE_LANDMARKS.items():
            result.append({
                'name': name,
                'lat': lat,
                'lon': lon
            })
        return result

    def compute_path(self, start, end, algo, prefs):
        start_node = self.get_node(start)
        end_node = self.get_node(end)

        if not start_node or not end_node:
            return None

        try:
            first_node = list(self.G.nodes())[0]
            use_int = isinstance(first_node, int)
            s_n = int(start_node) if use_int else start_node
            e_n = int(end_node) if use_int else end_node
        except:
            s_n, e_n = start_node, end_node

        if s_n not in self.G or e_n not in self.G:
            return None

        # Build weighted temp graph
        temp_G = nx.DiGraph()
        for u, v, data in self.G.edges(data=True):
            w = self._get_weight(u, v, prefs)
            if w != float('inf'):
                temp_G.add_edge(u, v, weight=w)

        for n in self.G.nodes():
            if n not in temp_G:
                temp_G.add_node(n)

        if algo == 'auto':
            # Logic for automatic algorithm selection
            # By default, use A* for efficiency on weighted graphs
            # If A* fails or if special conditions met, fall back to Dijkstra
            algo = 'astar'
            print(f"Auto-selected algorithm: {algo}")

        try:
            if algo == 'astar':
                def heuristic(u, v):
                    try:
                        x1, y1 = self.G.nodes[u]['x'], self.G.nodes[u]['y']
                        x2, y2 = self.G.nodes[v]['x'], self.G.nodes[v]['y']
                        return math.sqrt((x1-x2)**2 + (y1-y2)**2) * 100
                    except:
                        return 0
                path = nx.astar_path(temp_G, s_n, e_n, heuristic=heuristic, weight='weight')
            elif algo == 'dijkstra':
                path = nx.dijkstra_path(temp_G, s_n, e_n, weight='weight')
            elif algo == 'bfs':
                path = nx.shortest_path(temp_G, s_n, e_n)
            else:
                path = nx.dijkstra_path(temp_G, s_n, e_n, weight='weight')

            total_dist = 0
            total_time = 0
            for i in range(len(path) - 1):
                u, v = path[i], path[i+1]
                edge_data = self.G[u][v]
                total_dist += edge_data.get('distance', 0)
                if temp_G.has_edge(u, v):
                    total_time += temp_G[u][v]['weight']

            path_str = [str(n) for n in path]
            return {
                'path': path_str,
                'distance': round(total_dist, 2),
                'time': round(total_time * 60),
                'resolved_source': str(start_node),
                'resolved_dest': str(end_node),
                'trace': [str(n) for n in path], # Simple trace
                'algorithm_used': algo
            }
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            return None
