#!/usr/bin/env python3
"""
Simulador de seguimiento espacial para HU-GC-09 (ms_sports).

Genera coordenadas aleatorias continuas (0..100 en X e Y) para los jugadores
participantes y la pelota de un partido en estado IN_PROGRESS, enviándolas al
backend para que las persista en MySQL y las transmita por WebSocket al frontend.

Ejemplos de uso:
  1) Modo HTTP (sin dependencias externas, requiere token Bearer):
     python scripts/simulate_tracking.py --match-id 1 --token "TU_JWT"

  2) Modo Socket.IO (requiere: pip install python-socketio[client]):
     python scripts/simulate_tracking.py --match-id 1 --mode socket --token "TU_JWT"
"""

import argparse
import json
import random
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
    for idx, player in enumerate(players):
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


def run_socket_loop(base_url: str, match_id: int, token: str | None, interval: float, iterations: int):
    try:
        import socketio  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "Para --mode socket instala python-socketio[client]: pip install python-socketio[client]"
        ) from exc

    board = http_request(f"{base_url}/matches/{match_id}/board", token=token)
    players, ball_pos, positions = build_initial_state(board)

    sio = socketio.Client()
    sio.connect(base_url, namespaces=["/tracking"])
    print(f"Conectado por Socket.IO a {base_url}/tracking para partido {match_id}")

    try:
        step = 0
        while iterations == 0 or step < iterations:
            step += 1
            frame, ball_pos = next_frame(players, ball_pos, positions)
            sio.emit(
                "positions:batch",
                {"matchId": match_id, "positions": frame},
                namespace="/tracking",
            )
            print(f"[Socket Tick {step}] Emitidas {len(frame)} posiciones al partido {match_id}")
            time.sleep(interval)
    finally:
        sio.disconnect()


def main():
    parser = argparse.ArgumentParser(description="Simulador de seguimiento espacial HU-GC-09")
    parser.add_argument("--base-url", default="http://localhost:3001", help="URL base de ms_sports")
    parser.add_argument("--match-id", type=int, required=True, help="ID del partido en curso (IN_PROGRESS)")
    parser.add_argument("--token", default=None, help="Token JWT Bearer (requerido para endpoints HTTP protegidos)")
    parser.add_argument("--mode", choices=["http", "socket"], default="http", help="Canal de envío al backend")
    parser.add_argument("--interval", type=float, default=1.0, help="Segundos entre cada envío de coordenadas")
    parser.add_argument("--iterations", type=int, default=0, help="Cantidad de ciclos (0 = infinito hasta Ctrl+C)")
    args = parser.parse_args()

    try:
        if args.mode == "socket":
            run_socket_loop(args.base_url.rstrip("/"), args.match_id, args.token, args.interval, args.iterations)
        else:
            run_http_loop(args.base_url.rstrip("/"), args.match_id, args.token, args.interval, args.iterations)
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", errors="ignore")
        print(f"Error HTTP {err.code}: {detail}")
    except KeyboardInterrupt:
        print("\nSimulación detenida.")


if __name__ == "__main__":
    main()
