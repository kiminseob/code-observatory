"use client";

import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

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

export default function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState>({
    players: {},
    commits: [],
  });
  const [me, setMe] = useState<Player | null>(null);
  const meRef = useRef<Player | null>(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on("init", (data: { id: string; state: GameState }) => {
      setGameState(data.state);
      setMe(data.state.players[data.id]);
      meRef.current = data.state.players[data.id];
    });

    newSocket.on("stateUpdate", (state: GameState) => {
      setGameState(state);
      if (newSocket.id && state.players[newSocket.id]) {
        const myPlayer = state.players[newSocket.id];
        setMe(myPlayer);
        meRef.current = myPlayer;
      }
    });

    newSocket.on("gameOver", (data: { killer: string }) => {
      alert(`Git Conflict! You were overwritten by ${data.killer}.`);
      window.location.reload();
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const centerX = window.innerWidth / 2;
      const centerY = window.innerHeight / 2;
      mouseRef.current = {
        x: e.clientX - centerX,
        y: e.clientY - centerY,
      };
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const intervalId = setInterval(() => {
      if (!meRef.current) return;
      const worldX = meRef.current.x + mouseRef.current.x;
      const worldY = meRef.current.y + mouseRef.current.y;
      socket.emit("move", { x: worldX, y: worldY });
    }, 50);
    return () => clearInterval(intervalId);
  }, [socket]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const render = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;

      // Draw Background (Dark Terminal Theme)
      ctx.fillStyle = "#0d1117"; // GitHub Dim Dark
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const cameraX = me ? me.x : 1000;
      const cameraY = me ? me.y : 1000;

      ctx.save();
      ctx.translate(centerX - cameraX, centerY - cameraY);

      // Draw Grid Lines (Subtle Code Guide)
      ctx.strokeStyle = "#21262d"; // Darker gray
      ctx.lineWidth = 1;
      const gridSize = 100;

      for (let x = 0; x <= 2000; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 2000);
        ctx.stroke();
      }
      for (let y = 0; y <= 2000; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(2000, y);
        ctx.stroke();
      }

      // Draw World Borders (Neon Warning)
      ctx.strokeStyle = "#ff4757";
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 2000, 2000);

      // Draw Commits (Glowing Green Dots)
      gameState.commits.forEach((commit) => {
        ctx.beginPath();
        ctx.arc(commit.x, commit.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#2ecc71"; // Terminal Green
        ctx.shadowBlur = 10;
        ctx.shadowColor = "#2ecc71";
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.font = "10px 'Courier New', monospace";
        ctx.fillStyle = "#58a6ff"; // Blue text
        ctx.fillText(
          commit.message.substring(0, 25),
          commit.x - 20,
          commit.y + 20,
        );
      });

      // Draw Players
      Object.values(gameState.players).forEach((player) => {
        // Player Glow
        ctx.shadowBlur = 15;
        ctx.shadowColor = player.color;

        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
        ctx.fillStyle = player.color;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.textAlign = "center";

        // Name (Terminal Style)
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 14px 'Courier New', monospace";
        ctx.fillText(player.name, player.x, player.y - player.radius - 25);

        // Score
        ctx.fillStyle = "#8b949e";
        ctx.font = "12px 'Courier New', monospace";
        ctx.fillText(
          `${player.score} LOC`,
          player.x,
          player.y - player.radius - 10,
        );
      });

      // Draw Target Indicator (Debug)
      if (me) {
        ctx.beginPath();
        ctx.arc(
          me.x + mouseRef.current.x,
          me.y + mouseRef.current.y,
          5,
          0,
          Math.PI * 2,
        );
        ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
        ctx.stroke();
      }

      ctx.restore();

      // Vignette (Darker)
      const gradient = ctx.createRadialGradient(
        centerX,
        centerY,
        canvas.height / 2,
        centerX,
        centerY,
        canvas.height,
      );
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(1, "rgba(0,0,0,0.6)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      requestAnimationFrame(render);
    };

    render();
  }, [gameState, me]);

  const sortedPlayers = Object.values(gameState.players)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return (
    <>
      <canvas ref={canvasRef} className="block bg-[#0d1117]" />

      {/* HUD - Leaderboard */}
      <div className="fixed top-4 right-4 bg-[#161b22]/90 border border-[#30363d] text-white p-4 rounded-md backdrop-blur-sm shadow-xl font-mono">
        <h3 className="font-bold text-[#58a6ff] mb-2 border-b border-[#30363d] pb-1">
          Top Contributors
        </h3>
        <ul className="text-sm space-y-2">
          {sortedPlayers.map((p, i) => (
            <li key={p.id} className="flex justify-between w-48">
              <span
                className={
                  me?.id === p.id
                    ? "text-green-400 font-bold"
                    : "text-[#c9d1d9]"
                }
              >
                {i + 1}. {p.name}
              </span>
              <span className="text-[#8b949e]">{p.score}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* HUD - My Stats */}
      <div className="fixed bottom-4 left-4 font-mono">
        <h1 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-[#2ecc71] to-[#26a69a] drop-shadow-sm">
          Git Conflict.io
        </h1>
        {me && (
          <div className="mt-2 flex items-center space-x-2">
            <div className="bg-[#238636] text-white px-3 py-1 rounded-full text-xs font-bold border border-[rgba(255,255,255,0.1)]">
              branch: main
            </div>
            <div className="text-[#8b949e] text-xs">
              {Object.keys(gameState.players).length} active branches
            </div>
          </div>
        )}
      </div>
    </>
  );
}
