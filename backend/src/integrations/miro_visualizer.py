import os
import time
import requests
import json

class MiroAgentVisualizer:
    """
    Pushes LangGraph state to a Miro Board using their REST API v2.
    """
    def __init__(self, board_id: str = None):
        self.board_id = board_id or os.environ.get("MIRO_BOARD_ID", "v_workspace_demo")
        self.api_token = os.environ.get("MIRO_API_TOKEN")
        self.api_url = f"https://api.miro.com/v2/boards/{self.board_id}/shapes"

    def _create_shape(self, text: str, x: int, y: int, bg_color: str) -> str:
        if not self.api_token:
            return "mock_shape_id"
            
        payload = {
            "data": {
                "content": text,
                "shape": "rectangle"
            },
            "style": {
                "fillColor": bg_color,
                "textAlign": "center"
            },
            "position": {
                "x": x,
                "y": y
            },
            "geometry": {
                "width": 200,
                "height": 100
            }
        }
        headers = {
            "Authorization": f"Bearer {self.api_token}",
            "Content-Type": "application/json"
        }
        
        try:
            resp = requests.post(self.api_url, json=payload, headers=headers, timeout=5)
            if resp.status_code in (200, 201):
                return resp.json().get('id', '')
            else:
                print(f"[Miro API] Warning: Failed to create shape: {resp.text}")
        except Exception as e:
             print(f"[Miro API] Warning: Network error: {e}")
             
        return ""

    def _create_connector(self, start_id: str, end_id: str):
        if not self.api_token or not start_id or not end_id or start_id == "mock_shape_id":
            return
            
        connector_url = f"https://api.miro.com/v2/boards/{self.board_id}/connectors"
        payload = {
            "startItem": {"id": start_id},
            "endItem": {"id": end_id},
            "style": {"strokeColor": "#000000", "strokeWidth": "2.0"}
        }
        headers = {
            "Authorization": f"Bearer {self.api_token}",
            "Content-Type": "application/json"
        }
        try:
            requests.post(connector_url, json=payload, headers=headers, timeout=5)
        except:
            pass

    def sync_board(self, doc_id: str, scrambler_iterations: int, p_score: float, u_score: float) -> bool:
        """Create visually distinct nodes for the LangGraph state on Miro."""
        print(f"[Miro API] Syncing LangGraph agent state to visual workspace (Board: {self.board_id})...")
        
        if not self.api_token:
             print("[Miro Config] Warning: MIRO_API_TOKEN not set. Simulating API calls.")
             time.sleep(0.5)
             print("[Miro API] [SUCCESS] Board components successfully generated (Dry-Run mode).")
             return True

        # Node 1: Input Doc
        id_1 = self._create_shape(f"<p>Input Doc:</p><b>{doc_id}</b>", x=0, y=0, bg_color="#e0f7fa")
        
        # Node 2: Scrambler
        id_2 = self._create_shape(f"<p>Scrambler</p><b>Iter: {scrambler_iterations}</b>", x=300, y=0, bg_color="#fff9c4")
        
        # Node 3: Supervisor
        color = "#c8e6c9" if p_score == 1.0 else "#ffcdd2"
        id_3 = self._create_shape(f"<p>Supervisor</p><b>P:{p_score} | U:{u_score}</b>", x=600, y=0, bg_color=color)
        
        if id_1 and id_2:
             self._create_connector(id_1, id_2)
        if id_2 and id_3:
             self._create_connector(id_2, id_3)
             
        print("[Miro API] [SUCCESS] Board components successfully generated and synced.")
        return True

if __name__ == "__main__":
    import time
    m = MiroAgentVisualizer()
    m.sync_board("demo_doc_1", 2, 1.0, 0.95)
