import math
from typing import Any
from uuid import uuid4

from fastapi import WebSocket

from app.security import AuthUser

VALID_ROOMS = {
    "lobby",
    "meeting",
    "dokumen",
    "robotik",
    "software",
    "galeri",
    "admin_room",
    "member_room_1",
    "member_room_2",
}

VALID_MEETING_SEATS = {f"meeting-chair-{i}" for i in range(1, 9)}
VALID_WEBRTC_SIGNALS = {"webrtc_offer", "webrtc_answer", "webrtc_ice"}


def sanitize_room(raw: Any) -> str:
    if isinstance(raw, str) and raw in VALID_ROOMS:
        return raw
    return "lobby"


def sanitize_seat_id(raw: Any) -> str | None:
    if isinstance(raw, str) and raw in VALID_MEETING_SEATS:
        return raw
    return None


def _coerce_finite_float(value: Any, default: float) -> float:
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(parsed):
        return default
    return parsed


def sanitize_position(raw: Any) -> dict[str, float]:
    data = raw if isinstance(raw, dict) else {}
    x = max(-18.0, min(18.0, _coerce_finite_float(data.get("x"), 0.0)))
    y = max(0.0, min(2.0, _coerce_finite_float(data.get("y"), 0.0)))
    z = max(-13.0, min(22.5, _coerce_finite_float(data.get("z"), 5.8)))
    return {"x": x, "y": y, "z": z}


def sanitize_rotation(raw: Any) -> float:
    return _coerce_finite_float(raw, 3.14159)


class OfficeConnectionManager:
    def __init__(self) -> None:
        self.active_connections: dict[str, WebSocket] = {}
        self.players: dict[str, dict[str, Any]] = {}
        self.user_tokens: dict[str, str] = {}

    async def connect_authenticated(
        self, websocket: WebSocket, user: AuthUser, subprotocol: str | None = None
    ) -> str:
        await websocket.accept(subprotocol=subprotocol)
        client_id = f"conn_{uuid4().hex[:10]}"
        self.active_connections[client_id] = websocket
        self.user_tokens[client_id] = user.access_token

        player = {
            "id": client_id,
            "userId": user.id,
            "username": user.username,
            "name": user.full_name,
            "color": user.avatar_color,
            "role": user.role,
            "division": user.division,
            "avatarUrl": user.avatar_url,
            "position": {"x": 0.0, "y": 0.0, "z": 5.8},
            "rotationY": 3.14159,
            "roomId": "lobby",
            "isMoving": False,
            "isMuted": True,
            "seatId": None,
        }
        self.players[client_id] = player

        await self.send_personal(
            client_id,
            {
                "type": "welcome",
                "payload": {
                    "selfId": client_id,
                    "players": list(self.players.values()),
                },
            },
        )
        await self.broadcast(
            {"type": "player_joined", "payload": {"player": player}},
            exclude_id=client_id,
        )
        return client_id

    async def move_player(self, client_id: str, payload: dict[str, Any]) -> None:
        player = self.players.get(client_id)
        if player is None:
            return

        player["position"] = sanitize_position(payload.get("position"))
        player["rotationY"] = sanitize_rotation(payload.get("rotationY"))
        player["roomId"] = sanitize_room(payload.get("roomId"))
        player["isMoving"] = bool(payload.get("isMoving", False))

        requested_seat = sanitize_seat_id(payload.get("seatId"))
        if requested_seat is not None and player["roomId"] == "meeting":
            seat_taken = any(
                cid != client_id and other.get("seatId") == requested_seat
                for cid, other in self.players.items()
            )
            if not seat_taken:
                player["seatId"] = requested_seat
            elif player.get("seatId") != requested_seat:
                player["seatId"] = None
        else:
            player["seatId"] = None

        await self.broadcast(
            {
                "type": "player_moved",
                "payload": {
                    "id": client_id,
                    "position": player["position"],
                    "rotationY": player["rotationY"],
                    "roomId": player["roomId"],
                    "isMoving": player["isMoving"],
                    "seatId": player["seatId"],
                },
            },
            exclude_id=client_id,
        )

    async def update_voice_status(self, client_id: str, is_muted: bool) -> None:
        player = self.players.get(client_id)
        if player is None:
            return
        player["isMuted"] = bool(is_muted)
        await self.broadcast(
            {
                "type": "player_voice_updated",
                "payload": {
                    "id": client_id,
                    "userId": player["userId"],
                    "isMuted": player["isMuted"],
                },
            },
            room_id="meeting",
        )

    async def relay_webrtc_signal(
        self,
        sender_id: str,
        target_id: str,
        signal_type: str,
        data: Any,
    ) -> None:
        if signal_type not in VALID_WEBRTC_SIGNALS or not target_id or sender_id == target_id:
            return
        sender = self.players.get(sender_id)
        target = self.players.get(target_id)
        if sender is None or target is None:
            return
        if sender.get("roomId") != "meeting" or target.get("roomId") != "meeting":
            return
        await self.send_personal(
            target_id,
            {
                "type": signal_type,
                "payload": {
                    "fromId": sender_id,
                    "data": data,
                },
            },
        )

    async def kick_user(self, user_id: str) -> None:
        matching_clients = [
            cid for cid, player in self.players.items() if player.get("userId") == user_id
        ]
        for client_id in matching_clients:
            websocket = self.active_connections.get(client_id)
            if websocket is not None:
                try:
                    await websocket.close(code=4001, reason="Account deactivated")
                except Exception:
                    pass
            await self.disconnect(client_id)

    async def disconnect(self, client_id: str) -> None:
        self.active_connections.pop(client_id, None)
        self.user_tokens.pop(client_id, None)
        removed_player = self.players.pop(client_id, None)
        if removed_player is not None:
            await self.broadcast(
                {"type": "player_left", "payload": {"id": client_id}},
                exclude_id=client_id,
            )

    async def send_personal(self, client_id: str, message: dict[str, Any]) -> None:
        websocket = self.active_connections.get(client_id)
        if websocket is None:
            return
        try:
            await websocket.send_json(message)
        except Exception:
            pass

    async def broadcast(
        self,
        message: dict[str, Any],
        exclude_id: str | None = None,
        room_id: str | None = None,
    ) -> None:
        for target_id in list(self.players.keys()):
            if exclude_id is not None and target_id == exclude_id:
                continue
            target_player = self.players.get(target_id)
            if target_player is None:
                continue
            if room_id is not None and target_player.get("roomId") != room_id:
                continue
            await self.send_personal(target_id, message)

    def get_presence_snapshot(self) -> dict[str, Any]:
        rooms = {room: 0 for room in sorted(VALID_ROOMS)}
        player_list = list(self.players.values())
        for player in player_list:
            room = player.get("roomId", "lobby")
            if room in rooms:
                rooms[room] += 1
        return {
            "total": len(player_list),
            "rooms": rooms,
            "players": player_list,
        }


office_manager = OfficeConnectionManager()
