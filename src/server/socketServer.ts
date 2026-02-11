import { Server, Socket } from "socket.io";
// @ts-ignore
import { fetchCommits, getLatestCommit } from "../lib/commitFetcher.ts";

interface Player {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  radius: number;
  score: number;
  color: string;
  name: string;
}

interface Commit {
  id: string;
  x: number;
  y: number;
  value: number;
  message: string;
  author: string;
}

interface GameState {
  players: Record<string, Player>;
  commits: Commit[];
}

const gameState: GameState = {
  players: {},
  commits: [],
};

const MAP_WIDTH = 2000;
const MAP_HEIGHT = 2000;

export function initSocketServer(io: Server) {
  io.on("connection", (socket: Socket) => {
    console.log(`Player connected: ${socket.id}`);

    // Initialize player
    gameState.players[socket.id] = {
      id: socket.id,
      x: Math.random() * MAP_WIDTH,
      y: Math.random() * MAP_HEIGHT,
      targetX: 0,
      targetY: 0,
      radius: 20,
      score: 0,
      color: `hsl(${Math.random() * 360}, 70%, 50%)`,
      name: `User-${socket.id.substring(0, 4)}`,
    };

    // Set initial target to current pos
    gameState.players[socket.id].targetX = gameState.players[socket.id].x;
    gameState.players[socket.id].targetY = gameState.players[socket.id].y;

    socket.emit("init", { id: socket.id, state: gameState });

    socket.on("move", (data: { x: number; y: number }) => {
      const player = gameState.players[socket.id];
      if (player) {
        player.targetX = data.x;
        player.targetY = data.y;
      }
    });

    socket.on("disconnect", () => {
      console.log(`Player disconnected: ${socket.id}`);
      delete gameState.players[socket.id];
    });
  });

  // Fetch commits separately to avoid rate limiting
  setInterval(() => {
    fetchCommits().catch(console.error);
  }, 10000); // Fetch every 10 seconds

  // Game Loop
  setInterval(() => {
    // 0. Update Player Positions (Physics)
    // CAP SPEED logic for maximum control
    const MAX_SPEED = 2; // Very slow and controlled

    Object.values(gameState.players).forEach((player) => {
      const dx = player.targetX - player.x;
      const dy = player.targetY - player.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance > 1) {
        // Speed is proportional to distance but capped at MAX_SPEED
        const speed = Math.min(distance * 0.05, MAX_SPEED);

        player.x += (dx / distance) * speed;
        player.y += (dy / distance) * speed;

        // Boundary checks
        player.x = Math.max(0, Math.min(MAP_WIDTH, player.x));
        player.y = Math.max(0, Math.min(MAP_HEIGHT, player.y));
      }
    });

    // 1. Spawn Commits
    if (gameState.commits.length < 50) {
      const realCommit = getLatestCommit();

      if (realCommit) {
        gameState.commits.push({
          id: realCommit.id,
          x: Math.random() * MAP_WIDTH,
          y: Math.random() * MAP_HEIGHT,
          value: realCommit.lines,
          message: realCommit.message,
          author: realCommit.author,
        });
      } else if (Math.random() < 0.05) {
        // Fallback to mock if queue empty
        gameState.commits.push({
          id: Math.random().toString(36).substring(7),
          x: Math.random() * MAP_WIDTH,
          y: Math.random() * MAP_HEIGHT,
          value: Math.floor(Math.random() * 10) + 1,
          message: "chore: waiting for API...",
          author: "bot",
        });
      }
    }

    // 2. Collision Detection (Player vs Commit)
    Object.values(gameState.players).forEach((player) => {
      gameState.commits = gameState.commits.filter((commit) => {
        const dx = player.x - commit.x;
        const dy = player.y - commit.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < player.radius + 10) {
          // 10 is approx commit radius
          player.score += commit.value;
          player.radius += commit.value * 0.5; // Grow
          return false; // Remove commit
        }
        return true; // Keep commit
      });

      // Cap radius
      if (player.radius > 200) player.radius = 200;
    });

    // Broadcast State
    io.emit("stateUpdate", gameState);
  }, 1000 / 60);
}
