import http from "http";
import { WebSocketServer } from "ws";

const PORT = process.env.PORT || 3000;
const rooms = new Map();

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Rast Multiplayer Server is running");
});

const wss = new WebSocketServer({ server });

function getRoom(roomId) {
  if (!rooms.has(roomId)) rooms.set(roomId, new Map());
  return rooms.get(roomId);
}

function broadcast(roomId, payload, excludeId = null) {
  const room = rooms.get(roomId);
  if (!room) return;
  const msg = JSON.stringify(payload);
  for (const [id, entry] of room.entries()) {
    if (id === excludeId) continue;
    if (entry.ws.readyState === 1) entry.ws.send(msg);
  }
}

wss.on("connection", (ws) => {
  const playerId = "p_" + Math.random().toString(36).slice(2, 9);
  let currentRoom = "neighbor-lobby-01";

  ws.on("message", (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (data.type === "join") {
      currentRoom = String(data.roomId || "neighbor-lobby-01").slice(0, 40);
      const room = getRoom(currentRoom);

      const playersList = [];
      for (const [id, p] of room.entries()) {
        playersList.push({ id, state: p.state });
      }

      room.set(playerId, {
        ws,
        state: { x: 0, y: 1.72, z: 13.5, yaw: 0, torchOn: true }
      });

      ws.send(JSON.stringify({ type: "welcome", playerId, players: playersList }));
      broadcast(currentRoom, { type: "player_joined", playerId }, playerId);
    }

    if (data.type === "state" && data.state) {
      const room = getRoom(currentRoom);
      const entry = room.get(playerId);
      if (!entry) return;

      entry.state = {
        x: Number(data.state.x) || 0,
        y: Number(data.state.y) || 1.72,
        z: Number(data.state.z) || 0,
        yaw: Number(data.state.yaw) || 0,
        torchOn: Boolean(data.state.torchOn)
      };

      broadcast(currentRoom, { type: "player_state", playerId, state: entry.state }, playerId);
    }
  });

  ws.on("close", () => {
    const room = rooms.get(currentRoom);
    if (!room) return;
    room.delete(playerId);
    broadcast(currentRoom, { type: "player_left", playerId });
    if (room.size === 0) rooms.delete(currentRoom);
  });
});

server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
