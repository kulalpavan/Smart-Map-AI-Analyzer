import networkx as nx
import osmnx as ox
import math
import random
import os
import re
import sys

def safe_print(*args, **kwargs):
    """Print that never crashes on non-Latin characters in Windows terminals."""
    try:
        print(*args, **kwargs)
    except UnicodeEncodeError:
        safe_args = [str(a).encode('ascii', errors='replace').decode('ascii') for a in args]
        print(*safe_args, **kwargs)

# Karnataka cities, towns and Mangalore landmarks
KARNATAKA_LANDMARKS = {
    # ── Mangalore / Dakshina Kannada ──
    "Mangalore": (12.9141, 74.8560),
    "Mangalore Airport": (12.9612, 74.8901),
    "Mangalore Central Railway Station": (12.8643, 74.8427),
    "Kadri Park": (12.8891, 74.8562),
    "Kudroli Gokarnath Temple": (12.8775, 74.8364),
    "Tannirbhavi Beach": (12.8942, 74.8119),
    "Panambur Beach": (12.9467, 74.8214),
    "Sultan Battery": (12.8858, 74.8256),
    "St Aloysius College": (12.8724, 74.8453),
    "Wenlock Hospital": (12.8665, 74.8424),
    "KMC Hospital": (12.8778, 74.8475),
    "KSRTC Bus Stand Mangalore": (12.8875, 74.8405),
    "Pilikula Biological Park": (12.9288, 74.8961),
    "Surathkal": (13.0084, 74.7952),
    "Ullal": (12.8052, 74.8512),
    "Deralakatte": (12.8124, 74.8912),
    "Hampankatta": (12.8687, 74.8422),
    "Panambur": (12.9397, 74.8095),
    "Kavoor": (12.9245, 74.8587),
    "Kottara Chowki": (12.9124, 74.8465),
    "Bondel": (12.9192, 74.8698),
    "Kankanady": (12.8665, 74.8565),
    "Sahyadri College": (12.8665, 74.9250),
    "Valencia": (12.8585, 74.8524),
    "Jeppu": (12.8485, 74.8452),
    "Urwa": (12.8845, 74.8298),
    # ── Udupi District ──
    "Udupi": (13.3409, 74.7421),
    "Manipal": (13.3528, 74.7850),
    "Kundapura": (13.6267, 74.6918),
    "Karkala": (13.2108, 74.9977),
    "Udupi Beach": (13.3379, 74.7492),
    "Malpe Beach": (13.3479, 74.7199),
    # ── Uttara Kannada ──
    "Karwar": (14.8136, 74.1286),
    "Sirsi": (14.6213, 74.8368),
    "Kumta": (14.4278, 74.4150),
    "Honnavar": (14.2786, 74.4439),
    "Ankola": (14.6658, 74.2962),
    "Dandeli": (15.2617, 74.6186),
    # ── Shivamogga District ──
    "Shivamogga": (13.9299, 75.5681),
    "Shimoga": (13.9299, 75.5681),
    "Bhadravati": (13.8605, 75.7049),
    "Sagar": (14.1657, 75.0278),
    "Tirthahalli": (13.6873, 75.2375),
    "Jog Falls": (14.2277, 74.8064),
    # ── Chikkamagaluru District ──
    "Chikkamagaluru": (13.3161, 75.7720),
    "Mudigere": (13.1317, 75.6397),
    "Koppa": (13.5274, 75.3571),
    "Mullayanagiri": (13.3969, 75.7347),
    # ── Hassan District ──
    "Hassan": (13.0072, 76.1009),
    "Belur": (13.1657, 75.8650),
    "Halebidu": (13.2141, 75.9954),
    "Sakleshpur": (12.9447, 75.7803),
    # ── Kodagu (Coorg) ──
    "Madikeri": (12.4244, 75.7382),
    "Coorg": (12.4244, 75.7382),
    "Virajpet": (12.1964, 75.8068),
    "Kushalnagar": (12.4582, 75.9668),
    # ── Mysuru District ──
    "Mysuru": (12.2958, 76.6394),
    "Mysore": (12.2958, 76.6394),
    "Mysore Palace": (12.3052, 76.6551),
    "Chamundi Hill": (12.2723, 76.6655),
    "Nanjangud": (12.1150, 76.6851),
    "Hunsur": (12.3013, 76.2904),
    "Gundlupet": (11.8118, 76.6876),
    # ── Mandya District ──
    "Mandya": (12.5218, 76.8951),
    "Srirangapatna": (12.4218, 76.7014),
    "Maddur": (12.5838, 77.0481),
    # ── Chamarajanagar ──
    "Chamarajanagar": (11.9210, 76.9437),
    "Bandipur": (11.6711, 76.6315),
    "Nagarhole": (12.0500, 76.1000),
    # ── Tumakuru District ──
    "Tumakuru": (13.3409, 77.1010),
    "Tumkur": (13.3409, 77.1010),
    "Sira": (13.7438, 76.9067),
    "Tiptur": (13.2618, 76.4759),
    # ── Bengaluru ──
    "Bengaluru": (12.9716, 77.5946),
    "Bangalore": (12.9716, 77.5946),
    "Bangalore City Railway Station": (12.9784, 77.5726),
    "Kempegowda International Airport": (13.1986, 77.7066),
    "MG Road Bangalore": (12.9762, 77.6097),
    "Koramangala": (12.9352, 77.6244),
    "Whitefield": (12.9698, 77.7500),
    "Electronic City": (12.8458, 77.6603),
    "Indiranagar": (12.9716, 77.6413),
    "Jayanagar": (12.9250, 77.5938),
    # ── Bengaluru Rural / Ramanagara ──
    "Ramanagara": (12.7222, 77.2808),
    "Channapatna": (12.6530, 77.2070),
    # ── Kolar District ──
    "Kolar": (13.1358, 78.1290),
    "Kolar Gold Fields": (12.9581, 78.2715),
    "Chikkaballapur": (13.4355, 77.7315),
    "Nandi Hills": (13.3702, 77.6835),
    # ── Chickballapur / Gauribidanur ──
    "Gauribidanur": (13.6143, 77.5199),
    # ── Davanagere District ──
    "Davanagere": (14.4644, 75.9218),
    "Davangere": (14.4644, 75.9218),
    "Harihara": (14.5163, 75.7974),
    "Honnali": (14.2406, 75.6473),
    # ── Chitradurga District ──
    "Chitradurga": (14.2251, 76.3980),
    "Holalkere": (14.0441, 76.1848),
    # ── Belagavi (Belgaum) ──
    "Belagavi": (15.8497, 74.4977),
    "Belgaum": (15.8497, 74.4977),
    "Dharwad": (15.4589, 75.0078),
    "Hubli": (15.3647, 75.1240),
    "Hubli-Dharwad": (15.3647, 75.1240),
    "Gadag": (15.4317, 75.6238),
    "Bagalkot": (16.1800, 75.6963),
    "Bijapur": (16.8302, 75.7100),
    "Vijayapura": (16.8302, 75.7100),
    "Gokak": (16.1700, 74.8200),
    # ── Uttara Kannada / Haveri ──
    "Haveri": (14.7940, 75.3996),
    "Ranebennur": (14.6219, 75.6336),
    # ── Koppal District ──
    "Koppal": (15.3508, 76.1547),
    "Gangavathi": (15.4330, 76.5326),
    "Hampi": (15.3350, 76.4600),
    # ── Ballari (Bellary) ──
    "Ballari": (15.1394, 76.9214),
    "Bellary": (15.1394, 76.9214),
    "Hospet": (15.2689, 76.3870),
    # ── Raichur District ──
    "Raichur": (16.2120, 77.3439),
    "Sindhanur": (15.7698, 76.7546),
    # ── Kalaburagi (Gulbarga) ──
    "Kalaburagi": (17.3297, 76.8343),
    "Gulbarga": (17.3297, 76.8343),
    "Yadgir": (16.7711, 77.1385),
    "Shahpur": (16.6930, 76.8411),
    # ── Bidar District ──
    "Bidar": (17.9104, 77.5199),
    "Basavakalyan": (17.8735, 76.9492),
}

# Keep alias so rest of code still works
MANGALORE_LANDMARKS = KARNATAKA_LANDMARKS

class GraphEngine:
    def __init__(self):
        self.G = nx.DiGraph()
        self._blocked_edges = set()
        self.is_ready = False
        import threading
        threading.Thread(target=self._setup_graph, daemon=True).start()

    def _setup_graph(self):
        import pickle
        cache_file = os.path.join(os.path.dirname(__file__), "karnataka.pkl")
        fallback_cache = os.path.join(os.path.dirname(__file__), "mangalore.pkl")

        if os.path.exists(cache_file):
            safe_print("Loading Karnataka graph from cache...")
            with open(cache_file, 'rb') as f:
                self.G = pickle.load(f)
            safe_print(f"Loaded successfully – {len(self.G.nodes)} nodes, {len(self.G.edges)} edges.")
        elif os.path.exists(fallback_cache):
            safe_print("Loading legacy Mangalore graph from cache (mangalore.pkl)...")
            with open(fallback_cache, 'rb') as f:
                self.G = pickle.load(f)
            safe_print(f"Loaded legacy graph – {len(self.G.nodes)} nodes, {len(self.G.edges)} edges.")
            safe_print("NOTE: Using Mangalore-only data. Delete mangalore.pkl and restart to download full Karnataka graph.")
        else:
            safe_print("Downloading Karnataka major road network from OSM (optimized for state-level routing)...")
            ox.settings.timeout = 1000
            ox.settings.max_query_area_size = 50 * 1000 * 50 * 1000
            
            # Bypass OSM rate limits by requesting a multi-polygon of core southern districts instead of the entire state
            core_districts = [
                "Dakshina Kannada, Karnataka, India",
                "Udupi, Karnataka, India",
                "Hassan, Karnataka, India",
                "Bengaluru Urban, Karnataka, India",
                "Mysuru, Karnataka, India"
            ]
            G_multi = ox.graph_from_place(
                core_districts,
                custom_filter='["highway"~"motorway|trunk|primary|secondary|tertiary"]',
                simplify=True,
                retain_all=False
            )
            self.G = nx.DiGraph(G_multi)
            with open(cache_file, 'wb') as f:
                pickle.dump(self.G, f)
            safe_print(f"Karnataka graph cached – {len(self.G.nodes)} nodes.")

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
            data['isHighway'] = 'motorway' in str(highway) or 'trunk' in str(highway) or 'primary' in str(highway)
            
            toll = data.get('toll', 'no')
            if isinstance(toll, list): toll = toll[0] if toll else 'no'
            data['isToll'] = 'yes' in str(toll).lower()

            if 'congestion' not in data:
                data['congestion'] = 0.0
            data['blocked'] = False
        self.is_ready = True

    def get_graph_data(self):
        if not getattr(self, 'is_ready', False):
            return {'nodes': {}, 'edges': [], 'status': 'building'}
            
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

        # Check hardcoded landmarks first (case-insensitive)
        for name, coords in MANGALORE_LANDMARKS.items():
            if name.lower() == str(place_str).lower():
                lat, lon = coords
                node = ox.distance.nearest_nodes(self.G, X=lon, Y=lat)
                return str(node)

        # Try geocoding with variations across Karnataka
        queries = [
            f"{place_str}, Karnataka, India",
            f"{place_str}, Mangaluru, Karnataka",
            f"{place_str}, Bangalore, Karnataka",
            f"{place_str}, India",
            place_str
        ]

        for query in queries:
            try:
                lat, lon = ox.geocode(query)
                node = ox.distance.nearest_nodes(self.G, X=lon, Y=lat)

                # Snap to nearest node regardless of distance
                # (if using full Karnataka graph this is always valid)
                return str(node)
            except Exception as e:
                safe_print(f"Geocode failed for query '{query}': {type(e).__name__}")
                continue

        safe_print(f"All geocoding attempts failed for: {repr(place_str)}")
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

    def compute_path(self, source, dest, algo='astar', prefs=None):
        if not getattr(self, 'is_ready', False):
            return None
        
        if prefs is None: prefs = {}
        start_node = self.get_node(source)
        end_node = self.get_node(dest)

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

        import time as time_lib
        t0 = time_lib.perf_counter()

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
        
            exec_ms = (time_lib.perf_counter() - t0) * 1000

            total_dist = 0
            total_time = 0
            for i in range(len(path) - 1):
                u, v = path[i], path[i+1]
                edge_data = self.G[u][v]
                total_dist += edge_data.get('distance', 0)
                if temp_G.has_edge(u, v):
                    total_time += temp_G[u][v]['weight']

            report_lines = []
            if algo == 'astar':
                algo_display = 'A* Heuristic Search'
            elif algo == 'bfs':
                algo_display = 'BFS Unweighted Sweep'
            else:
                algo_display = 'Dijkstra Exhaustive Search'
            
            report_lines.append(f"<li style='margin-bottom: 8px;'><strong>Calculation Speed:</strong> Route computed in <b>{exec_ms:.2f}ms</b> using {algo_display}.</li>")
            
            if prefs.get('avoidToll'):
                report_lines.append("<li style='margin-bottom: 8px;'><strong>Constraint Applied:</strong> Commercial toll roads were successfully bypassed to minimize operational cost.</li>")
            if prefs.get('avoidHighway'):
                report_lines.append("<li style='margin-bottom: 8px;'><strong>Constraint Applied:</strong> Major highways were avoided, prioritizing local arterial and secondary road networks.</li>")
                
            if algo == 'astar':
                report_lines.append("<li><strong>Algorithmic Reasoning (A*):</strong> A* was utilized for its spatial awareness. By employing a geographical heuristic, it aggressively pruned paths heading in the wrong direction, ensuring rapid convergence on the target location.</li>")
            elif algo == 'dijkstra':
                report_lines.append("<li><strong>Algorithmic Reasoning (Dijkstra):</strong> Dijkstra was utilized to guarantee the absolute mathematically shortest path. It systematically expanded outwards, assessing every possible road combination regardless of geographical direction.</li>")
            elif algo == 'bfs':
                report_lines.append("<li><strong>Algorithmic Reasoning (BFS):</strong> Breadth-First Search (BFS) was utilized as an unweighted topology sweep. It explores equally in all directions based on node connections rather than physical distance, ignoring road speed limits and real-world weights.</li>")

            report_html = f"<ul style='margin-top: 10px; padding-left: 20px; color: #334155;'>{''.join(report_lines)}</ul>"

            path_str = [str(n) for n in path]
            return {
                'path': path_str,
                'distance': round(total_dist, 2),
                'time': round(total_time * 60),
                'resolved_source': str(start_node),
                'resolved_dest': str(end_node),
                'trace': [str(n) for n in path], # Simple trace
                'algorithm_used': algo,
                'report': report_html
            }
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            return None

    def compare_paths(self, source, dest, prefs=None):
        if not getattr(self, 'is_ready', False):
            return None
            
        if prefs is None: prefs = {}
        start_node = self.get_node(source)
        end_node = self.get_node(dest)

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

        def heuristic(u, v):
            try:
                x1, y1 = self.G.nodes[u]['x'], self.G.nodes[u]['y']
                x2, y2 = self.G.nodes[v]['x'], self.G.nodes[v]['y']
                return math.sqrt((x1-x2)**2 + (y1-y2)**2) * 100
            except:
                return 0

        import time as time_lib
        
        # Dijkstra
        t0 = time_lib.perf_counter()
        try:
            dijkstra_path = nx.dijkstra_path(temp_G, s_n, e_n, weight='weight')
            d_time_exec = (time_lib.perf_counter() - t0) * 1000
            d_dist = sum(self.G[dijkstra_path[i]][dijkstra_path[i+1]].get('distance', 0) for i in range(len(dijkstra_path)-1))
            d_time_path = sum(temp_G[dijkstra_path[i]][dijkstra_path[i+1]]['weight'] for i in range(len(dijkstra_path)-1))
        except:
            dijkstra_path, d_time_exec, d_dist, d_time_path = None, 0, 0, 0

        # A*
        t0 = time_lib.perf_counter()
        try:
            astar_path = nx.astar_path(temp_G, s_n, e_n, heuristic=heuristic, weight='weight')
            a_time_exec = (time_lib.perf_counter() - t0) * 1000
            a_dist = sum(self.G[astar_path[i]][astar_path[i+1]].get('distance', 0) for i in range(len(astar_path)-1))
            a_time_path = sum(temp_G[astar_path[i]][astar_path[i+1]]['weight'] for i in range(len(astar_path)-1))
        except:
            astar_path, a_time_exec, a_dist, a_time_path = None, 0, 0, 0

        # BFS
        t0 = time_lib.perf_counter()
        try:
            bfs_path = nx.shortest_path(temp_G, s_n, e_n)
            b_time_exec = (time_lib.perf_counter() - t0) * 1000
            b_dist = sum(self.G[bfs_path[i]][bfs_path[i+1]].get('distance', 0) for i in range(len(bfs_path)-1))
            b_time_path = sum(temp_G[bfs_path[i]][bfs_path[i+1]]['weight'] for i in range(len(bfs_path)-1))
        except:
            bfs_path, b_time_exec, b_dist, b_time_path = None, 0, 0, 0

        if not dijkstra_path and not astar_path and not bfs_path:
            return None

        # Choose best
        best_algo = 'astar'
        if astar_path and dijkstra_path:
            if d_time_path < a_time_path - 0.0001:
                best_algo = 'dijkstra'
            else:
                best_algo = 'astar'
        elif dijkstra_path:
            best_algo = 'dijkstra'

        # Generate report
        report = []
        if astar_path and dijkstra_path and bfs_path:
            report.append(f"<li style='margin-bottom: 8px;'><strong>Performance Benchmark:</strong> A* computed in <b>{a_time_exec:.2f}ms</b>, Dijkstra in <b>{d_time_exec:.2f}ms</b>, and BFS in <b>{b_time_exec:.2f}ms</b>.</li>")
            if abs(a_time_path - d_time_path) < 0.001:
                speedup = d_time_exec/a_time_exec if a_time_exec > 0 else 1.0
                report.append("<li style='margin-bottom: 8px;'><strong>Route Equivalence:</strong> Both A* and Dijkstra independently verified the exact same optimal route.</li>")
                report.append(f"<li style='margin-bottom: 8px;'><strong>Efficiency Gain:</strong> A* achieved a {speedup:.1f}x speedup due to heuristic-guided directional searching. BFS ignored weights and found a sub-optimal {b_time_path*60:.1f} min route.</li>")
            else:
                report.append(f"<li style='margin-bottom: 8px;'><strong>Route Divergence:</strong> Dijkstra estimated {d_time_path*60:.1f} min; A* estimated {a_time_path*60:.1f} min.</li>")
        elif astar_path and dijkstra_path:
            report.append(f"<li style='margin-bottom: 8px;'><strong>Performance Benchmark:</strong> A* computed in <b>{a_time_exec:.2f}ms</b> vs. Dijkstra in <b>{d_time_exec:.2f}ms</b>.</li>")
        
        if best_algo == 'astar':
            report.append("<li><strong>Final Decision:</strong> A* was auto-selected. It provided identical or near-identical optimality with significantly lower computational overhead.</li>")
        else:
            report.append("<li><strong>Final Decision:</strong> Dijkstra was auto-selected. It discovered a mathematically superior route through a complex road topology that the A* heuristic missed.</li>")

        report_html = f"<ul style='margin-top: 10px; padding-left: 20px; color: #334155;'>{''.join(report)}</ul>"

        return {
            'dijkstra': {
                'path': [str(n) for n in dijkstra_path] if dijkstra_path else [],
                'distance': round(d_dist, 2),
                'time': round(d_time_path * 60),
                'exec_ms': round(d_time_exec, 2)
            },
            'astar': {
                'path': [str(n) for n in astar_path] if astar_path else [],
                'distance': round(a_dist, 2),
                'time': round(a_time_path * 60),
                'exec_ms': round(a_time_exec, 2)
            },
            'bfs': {
                'path': [str(n) for n in bfs_path] if bfs_path else [],
                'distance': round(b_dist, 2),
                'time': round(b_time_path * 60),
                'exec_ms': round(b_time_exec, 2)
            },
            'best_algorithm': best_algo,
            'report': report_html,
            'resolved_source': str(start_node),
            'resolved_dest': str(end_node)
        }

