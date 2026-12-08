#!/usr/bin/env python3
"""
Simulador de seguimiento espacial para HU-GC-09 (ms_sports).

Modo automático (solo darle Ejecutar / Play):
  python scripts/simulate_tracking.py
  Se conecta por Socket.IO a /tracking y espera a que el frontend abra la
  pizarra de cualquier partido en curso (IN_PROGRESS) para empezar a enviar
  coordenadas aleatorias en tiempo real sin necesidad de token ni match_id.

Modo manual por consola (opcional):
  python scripts/simulate_tracking.py --match-id 1 --token "TU_JWT"
"""

import argparse
import json
import random
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone


def http_request(url: str, method: str = "GET", token: str | None = None, body: dict | None = None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=10) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw else None


def clamp(value: float, low: float = 5.0, high: float = 95.0) -> float:
    return round(max(low, min(high, value)), 3)


def step_coord(x: float, y: float, max_step: float = 8.0) -> tuple[float, float]:
    return clamp(x + random.uniform(-max_step, max_step)), clamp(y + random.uniform(-max_step, max_step))


def build_initial_state(board: dict):
    players = board.get("players", [])
    ball = board.get("ball")

    positions = {}
    for player in players:
        px = player.get("x")
        py = player.get("y")
        if px is None or py is None:
            is_home = player.get("teamSide") == "HOME"
            px = random.uniform(15.0, 45.0) if is_home else random.uniform(55.0, 85.0)
            py = random.uniform(15.0, 85.0)
        positions[("PLAYER", player["id"])] = (float(px), float(py))

    ball_pos = None
    if ball is not None:
        bx = ball.get("x") if ball.get("x") is not None else 50.0
        by = ball.get("y") if ball.get("y") is not None else 50.0
        ball_pos = (ball["id"], float(bx), float(by))

    return players, ball_pos, positions


def next_frame(players, ball_pos, positions):
    now_iso = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    frame = []

    for player in players:
        key = ("PLAYER", player["id"])
        x, y = step_coord(*positions[key])
        positions[key] = (x, y)
        frame.append({
            "playerId": player["id"],
            "x": x,
            "y": y,
            "recordedAt": now_iso,
        })

    if ball_pos is not None:
        ball_id, bx, by = ball_pos
        nbx, nby = step_coord(bx, by, max_step=12.0)
        ball_pos = (ball_id, nbx, nby)
        frame.append({
            "ballId": ball_id,
            "x": nbx,
            "y": nby,
            "recordedAt": now_iso,
        })

    return frame, ball_pos


def run_auto_socket_loop(base_url: str, interval: float):
    try:
        import socketio  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "Instala python-socketio[client]: pip install python-socketio[client]"
        ) from exc

    sio = socketio.Client() # Crea el cliente socket 
    lock = threading.Lock()
    active_matches: dict[int, tuple[list, tuple | None, dict]] = {}

    @sio.on("simulation:start", namespace="/tracking")
    def on_simulation_start(board):
        match_id = board.get("match", {}).get("id")
        if not match_id:
            return
        players, ball_pos, positions = build_initial_state(board)
        if not players and ball_pos is None:
            print(f"[Partido {match_id}] Sin jugadores con contrato ni pelota asignada.")
            return
        with lock:
            active_matches[match_id] = (players, ball_pos, positions)
        print(f"[Partido {match_id}] Simulación iniciada (jugadores={len(players)}, pelota={'si' if ball_pos else 'no'})")

    @sio.on("simulation:stop", namespace="/tracking")
    def on_simulation_stop(payload):
        match_id = (payload or {}).get("matchId")
        with lock:
            removed = active_matches.pop(match_id, None)
        if removed is not None:
            print(f"[Partido {match_id}] Pizarra cerrada, simulación pausada.")

    @sio.event(namespace="/tracking")
    def connect():
        print(f"Conectado a {base_url}/tracking. Esperando que abras una pizarra en el frontend...")
        sio.emit("simulator:register", namespace="/tracking")  # "Le dice al backend registrame como simulador e indica por cuál puerta o pabellón  del backend (/tracking) debe enviar ese mensaje"
  
    sio.connect(base_url, namespaces=["/tracking"])

    try:
        step = 0
        while True:
            with lock:
                match_ids = list(active_matches.keys())
                for match_id in match_ids:
                    players, ball_pos, positions = active_matches[match_id]
                    frame, ball_pos = next_frame(players, ball_pos, positions)
                    active_matches[match_id] = (players, ball_pos, positions)
                    if frame:
                        sio.emit(
                            "positions:batch",
                            {"matchId": match_id, "positions": frame},
                            namespace="/tracking",
                        )
                        step += 1
                        print(f"[Tick {step}] Partido {match_id}: enviadas {len(frame)} posiciones")
            time.sleep(interval)
    finally:
        sio.disconnect()


def run_http_loop(base_url: str, match_id: int, token: str | None, interval: float, iterations: int):
    board = http_request(f"{base_url}/matches/{match_id}/board", token=token)
    players, ball_pos, positions = build_initial_state(board)

    if not players and ball_pos is None:
        print(f"El partido {match_id} no tiene jugadores con contrato ni pelota asignada.")
        return

    print(f"Simulando partido {match_id} vía HTTP -> Socket (jugadores={len(players)}, pelota={'si' if ball_pos else 'no'})")
    step = 0
    while iterations == 0 or step < iterations:
        step += 1
        frame, ball_pos = next_frame(players, ball_pos, positions)
        http_request(
            f"{base_url}/matches/{match_id}/positions",
            method="POST",
            token=token,
            body={"positions": frame},
        )
        print(f"[Tick {step}] Enviadas {len(frame)} posiciones al partido {match_id}")
        time.sleep(interval)


def main():
    parser = argparse.ArgumentParser(description="Simulador de seguimiento espacial HU-GC-09")
    parser.add_argument("--base-url", default="http://localhost:3001", help="URL base de ms_sports")
    parser.add_argument("--match-id", type=int, default=None, help="ID del partido (si se omite, escucha automáticamente al frontend)")
    parser.add_argument("--token", default=None, help="Token JWT Bearer (solo requerido en modo HTTP manual)")
    parser.add_argument("--interval", type=float, default=0.5, help="Segundos entre cada envío de coordenadas")
    parser.add_argument("--iterations", type=int, default=0, help="Cantidad de ciclos en modo manual (0 = infinito)")
    args = parser.parse_args()

    try:
        if args.match_id is None:
            run_auto_socket_loop(args.base_url.rstrip("/"), args.interval)
        else:
            run_http_loop(args.base_url.rstrip("/"), args.match_id, args.token, args.interval, args.iterations)
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="ignore")
        print(f"Error HTTP {err.code}: {detail}")
    except KeyboardInterrupt:
        print("\nSimulación detenida.")


if __name__ == "__main__":
    main()
