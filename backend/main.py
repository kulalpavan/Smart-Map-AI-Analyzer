from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from graph_engine import GraphEngine
import os

app = FastAPI(title="Mangalore AI Navigator API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = GraphEngine()

class PathRequest(BaseModel):
    source: str
    destination: str
    algorithm: str
    preferences: dict

class EdgeRequest(BaseModel):
    source: str
    target: str

@app.get("/api/graph")
def get_graph():
    return engine.get_graph_data()

@app.get("/api/landmarks")
def get_landmarks():
    return engine.get_landmarks()

@app.post("/api/simulate_traffic")
def simulate_traffic():
    engine.simulate_traffic()
    return engine.get_graph_data()

@app.post("/api/reset")
def reset():
    engine.reset_traffic()
    return engine.get_graph_data()

@app.post("/api/block_edge")
def block_edge(req: EdgeRequest):
    engine.block_edge(req.source, req.target)
    return engine.get_graph_data()

@app.post("/api/path")
def compute_path(req: PathRequest):
    result = engine.compute_path(req.source, req.destination, req.algorithm, req.preferences)
    if not result:
        raise HTTPException(status_code=404, detail="No path found between these locations")
    return result

# Serve frontend
frontend_path = os.path.join(os.path.dirname(__file__), "..", "frontend")
app.mount("/", StaticFiles(directory=frontend_path, html=True), name="frontend")
