"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DirectoryPicker from "./DirectoryPicker";
import { scanLocalDirectory } from "@/utils/browserScanner";

// Types
interface FileNode {
  path: string;
  name: string;
  type: "blob" | "tree" | "component";
  size: number;
  lastModified?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  parentPath: string | null;
  color: string;
  radius: number;
  contributors?: {
    login: string;
    avatar_url: string;
    imgElement?: HTMLImageElement;
  }[];
  creationDate: number;
  complexity: number;
  hookCount?: number;
  lineCount?: number;
  controlFlowScore?: number;
  inDegree: number;
  outDegree: number;
  isHeavy: boolean;
  isCircular: boolean;
  layer?: "page" | "component" | "hook" | "util" | "other";
}

interface Link {
  source: string;
  target: string;
  type?: "folder" | "dependency";
}

export default function GalaxyCanvas({
  owner,
  repo,
}: {
  owner: string;
  repo: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [nodes, setNodes] = useState<FileNode[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const [loading, setLoading] = useState(true);
  const [projectPath, setProjectPath] = useState<string>("");
  const [error, setError] = useState("");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Physics Parameters
  const attractionForce = 0.01;
  const repulsionForce = 1500;
  const damping = 0.9;
  const centerForce = 0.005;

  // Interaction
  const [zoom, setZoom] = useState(0.5);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const lastMousePos = useRef({ x: 0, y: 0 });

  const nodesRef = useRef(nodes);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  const calculateNodeRadius = (size: number, complexity: number) => {
    // Base size 10, plus sqrt of size for growth, plus small bonus for complexity
    const sizeWeight = Math.sqrt(size / 50);
    const complexityWeight = complexity * 2;
    return Math.min(60, 10 + sizeWeight + complexityWeight);
  };

  const fetchBrowserData = async () => {
    try {
      setLoading(true);
      setError("");

      const dirHandle = await (window as any).showDirectoryPicker();
      const data = await scanLocalDirectory(dirHandle);

      const newNodes: FileNode[] = [];
      const newLinks: Link[] = [];

      data.nodes.forEach((n) => {
        let color = "#3498db"; // Component
        if (n.layer === "page") color = "#e74c3c";
        else if (n.layer === "hook") color = "#f1c40f";
        else if (n.layer === "util") color = "#2ecc71";

        const radius = calculateNodeRadius(n.size, n.complexity);

        // Initial Position based on Layer (Ring Layout)
        let dist = 300;
        if (n.layer === "page") dist = 600;
        else if (n.layer === "hook" || n.layer === "util") dist = 150;

        const angle = Math.random() * Math.PI * 2;

        newNodes.push({
          path: n.id,
          name: n.name,
          type: "component",
          size: n.size,
          complexity: n.complexity,
          inDegree: n.inDegree,
          outDegree: n.outDegree,
          hookCount: n.hookCount,
          lineCount: n.lineCount,
          controlFlowScore: n.controlFlowScore,
          isHeavy: n.isHeavy,
          isCircular: n.isCircular,
          layer: n.layer,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist,
          vx: 0,
          vy: 0,
          parentPath: null,
          color,
          radius,
          creationDate: Date.now(),
        });
      });

      data.links.forEach((l) => {
        newLinks.push({
          source: l.source,
          target: l.target,
          type: "dependency",
        });
      });

      setNodes(newNodes);
      setLinks(newLinks);
      setLoading(false);
    } catch (e: any) {
      if (e.name !== "AbortError") setError(e.message);
      setLoading(false);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");

      const url = projectPath
        ? `/api/component-map?path=${encodeURIComponent(projectPath)}`
        : "/api/component-map";

      const res = await fetch(url);
      const data = await res.json();

      if (data.error) throw new Error(data.error);

      const newNodes: FileNode[] = [];
      const newLinks: Link[] = [];

      data.nodes.forEach((n: any) => {
        let color = "#3498db";
        if (n.complexity > 5) color = "#e74c3c";
        else if (n.complexity > 2) color = "#e67e22";
        else if (n.complexity === 0) color = "#95a5a6";

        const radius = calculateNodeRadius(n.size || 1000, n.complexity);

        newNodes.push({
          path: n.id,
          name: n.name,
          type: "component",
          size: n.size || 1000,
          complexity: n.complexity,
          inDegree: n.complexity, // Fallback for API
          outDegree: 0,
          isHeavy: false,
          isCircular: false,
          x: (Math.random() - 0.5) * 1000,
          y: (Math.random() - 0.5) * 1000,
          vx: 0,
          vy: 0,
          parentPath: null,
          color,
          radius,
          creationDate: Date.now(),
        });
      });

      data.links.forEach((l: any) => {
        newLinks.push({
          source: l.source,
          target: l.target,
          type: "dependency",
        });
      });

      setNodes(newNodes);
      setLinks(newLinks);
      setLoading(false);
    } catch (e: any) {
      setError(e.message);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [owner, repo, projectPath]);

  const formatSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;

    const tick = () => {
      const visibleNodes = nodesRef.current;

      // Repulsion
      for (let i = 0; i < visibleNodes.length; i++) {
        for (let j = i + 1; j < visibleNodes.length; j++) {
          const u = visibleNodes[i];
          const v = visibleNodes[j];
          const dx = v.x - u.x;
          const dy = v.y - u.y;
          const distSq = dx * dx + dy * dy || 1;
          const dist = Math.sqrt(distSq);

          if (dist < 300) {
            const force = repulsionForce / distSq;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            u.vx -= fx;
            u.vy -= fy;
            v.vx += fx;
            v.vy += fy;
          }
        }
      }

      // Springs (Dependencies)
      links.forEach((link) => {
        const sourceNode = visibleNodes.find((n) => n.path === link.source);
        const targetNode = visibleNodes.find((n) => n.path === link.target);

        if (sourceNode && targetNode) {
          const dx = targetNode.x - sourceNode.x;
          const dy = targetNode.y - sourceNode.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = (dist - 150) * attractionForce;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          sourceNode.vx += fx;
          sourceNode.vy += fy;
          targetNode.vx -= fx;
          targetNode.vy -= fy;
        }
      });

      // Gravity & Layer Constraints
      visibleNodes.forEach((node) => {
        const dist = Math.sqrt(node.x * node.x + node.y * node.y) || 1;

        // Target distance based on layer
        let targetDist = 300;
        if (node.layer === "page") targetDist = 600;
        if (node.layer === "hook" || node.layer === "util") targetDist = 100;

        const force = (dist - targetDist) * centerForce;
        node.vx -= (node.x / dist) * force;
        node.vy -= (node.y / dist) * force;
      });

      // Apply
      visibleNodes.forEach((node) => {
        node.vx *= damping;
        node.vy *= damping;
        node.x += node.vx;
        node.y += node.vy;
      });

      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const cx = canvas.width / 2 + camera.x;
      const cy = canvas.height / 2 + camera.y;

      ctx.fillStyle = "#0d1117";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);

      // Render Links
      links.forEach((link) => {
        const t = visibleNodes.find((n) => n.path === link.target);
        const s = visibleNodes.find((n) => n.path === link.source);

        if (t && s) {
          const isHighlighted =
            selectedNodeId === s.path || selectedNodeId === t.path;
          ctx.beginPath();
          ctx.strokeStyle = isHighlighted
            ? "rgba(168, 85, 247, 0.8)"
            : "rgba(147, 51, 234, 0.2)";
          ctx.lineWidth = isHighlighted ? 2 : 1;
          const angle = Math.atan2(t.y - s.y, t.x - s.x);
          const headlen = 10;
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(t.x, t.y);
          ctx.stroke();

          if (isHighlighted || zoom > 0.8) {
            ctx.beginPath();
            ctx.moveTo(t.x, t.y);
            ctx.lineTo(
              t.x - headlen * Math.cos(angle - Math.PI / 6),
              t.y - headlen * Math.sin(angle - Math.PI / 6),
            );
            ctx.moveTo(t.x, t.y);
            ctx.lineTo(
              t.x - headlen * Math.cos(angle + Math.PI / 6),
              t.y - headlen * Math.sin(angle + Math.PI / 6),
            );
            ctx.stroke();
          }
        }
      });

      // Render Nodes
      visibleNodes.forEach((node) => {
        const isDimmed =
          selectedNodeId &&
          selectedNodeId !== node.path &&
          !links.some(
            (l) =>
              (l.source === selectedNodeId && l.target === node.path) ||
              (l.target === selectedNodeId && l.source === node.path),
          );

        if (node.inDegree > 3) {
          ctx.beginPath();
          const pulse = (Math.sin(Date.now() / 400) + 1) * 5;
          ctx.arc(node.x, node.y, node.radius + pulse + 5, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        if (node.isHeavy) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 8, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255, 165, 0, 0.4)";
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const entryNames = [
          "page.tsx",
          "layout.tsx",
          "route.ts",
          "loading.tsx",
          "error.tsx",
        ];
        const isNextEntry = entryNames.includes(node.name);
        const isGhost =
          node.inDegree === 0 &&
          !isNextEntry &&
          node.layer !== "page" &&
          !node.path.includes("layout") &&
          !node.path.includes("route");
        ctx.globalAlpha = isDimmed ? 0.2 : isGhost ? 0.3 : 1.0;

        ctx.beginPath();
        ctx.shadowBlur = node.radius * 2;
        ctx.shadowColor = isGhost ? "#666" : node.color;
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fillStyle = isGhost ? "#444" : node.color;
        ctx.fill();
        ctx.shadowBlur = 0;

        if (node.isCircular) {
          ctx.strokeStyle = "#ff4444";
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        if (selectedNodeId === node.path) {
          ctx.strokeStyle = "#fff";
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        if (zoom > 0.3 || selectedNodeId === node.path) {
          ctx.fillStyle = "#fff";
          ctx.font = `${selectedNodeId === node.path ? 16 : 12 / Math.sqrt(zoom)}px monospace`;
          const label = `${node.name} (${formatSize(node.size)})`;
          ctx.fillText(label, node.x + node.radius + 5, node.y + 4);
        }
        ctx.globalAlpha = 1.0;
      });

      ctx.restore();
      animId = requestAnimationFrame(tick);
    };

    tick();
    return () => cancelAnimationFrame(animId);
  }, [
    links,
    zoom,
    camera,
    selectedNodeId,
    damping,
    repulsionForce,
    attractionForce,
    centerForce,
  ]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => Math.max(0.1, Math.min(5, z - e.deltaY * 0.001)));
    };
    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => window.removeEventListener("wheel", handleWheel);
  }, []);

  return (
    <div className="relative w-full h-screen bg-[#0d1117] overflow-hidden">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center z-50 bg-black/80 text-white">
          <div className="text-2xl font-mono animate-pulse">
            Scanning Sector...
          </div>
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center z-50 bg-black/90 text-red-500 p-4 text-center">
          <div className="text-xl font-mono">Mission Failed: {error}</div>
          <button
            onClick={() => setError("")}
            className="mt-4 px-6 py-2 bg-white/10 hover:bg-white/20 rounded-full text-white text-xs font-mono"
          >
            DISMISS
          </button>
        </div>
      )}

      <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-50">
        <div className="bg-black/50 p-1 rounded-full border border-white/10 backdrop-blur-md">
          <div className="px-4 py-2 rounded-full font-mono text-sm bg-purple-600 text-white border-purple-400 shadow-lg shadow-purple-900/40">
            ⚛️ Architecture View
          </div>
        </div>

        <div className="flex gap-2 bg-black/50 p-1 rounded-full border border-white/10 backdrop-blur-md pointer-events-auto">
          <button
            onClick={() => setIsPickerOpen(true)}
            className="hover:bg-white/10 p-2 rounded-full transition-colors text-lg"
            title="Browse Folders"
          >
            📂
          </button>
          <input
            type="text"
            placeholder="Local Project Path..."
            className="bg-transparent border-none text-white text-xs font-mono px-4 py-2 outline-none w-64 md:w-80"
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
          />
          <button
            onClick={() => fetchData()}
            className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-full text-xs font-mono border border-white/10"
          >
            SCAN (API)
          </button>
          <button
            onClick={() => fetchBrowserData()}
            className="bg-purple-600/50 hover:bg-purple-600 text-white px-4 py-2 rounded-full text-xs font-mono border border-purple-400/30 transition-all font-bold"
          >
            WEB SCAN (POC)
          </button>
        </div>
      </div>

      <div className="absolute top-20 right-4 flex flex-col items-end gap-2 z-50 pointer-events-none">
        <div className="bg-black/80 p-4 border border-orange-500/30 rounded-xl font-mono text-[10px] text-white backdrop-blur-md shadow-2xl max-w-xs transition-all hover:border-orange-500/60 pointer-events-auto">
          <h3 className="text-orange-400 font-bold mb-2 flex items-center gap-2 text-xs">
            <span>🚀</span> OPTIMIZATION ADVISOR
          </h3>
          <div className="space-y-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
            {nodes
              .filter((n) => {
                const entryNames = [
                  "page.tsx",
                  "layout.tsx",
                  "route.ts",
                  "loading.tsx",
                  "error.tsx",
                ];
                const isNextEntry = entryNames.includes(n.name);
                return (
                  n.inDegree === 0 &&
                  !isNextEntry &&
                  n.layer !== "page" &&
                  !n.path.includes("layout") &&
                  !n.path.includes("route")
                );
              })
              .slice(0, 3)
              .map((n) => (
                <div
                  key={n.path}
                  className="p-2 bg-white/5 rounded border-l-2 border-gray-500"
                >
                  <div className="text-gray-400 font-bold mb-1">
                    GHOST MODULE
                  </div>
                  <div>
                    `{n.name}` is unused. Delete to save {formatSize(n.size)}.
                  </div>
                </div>
              ))}
            {nodes
              .filter((n) => n.isHeavy)
              .slice(0, 2)
              .map((n) => (
                <div
                  key={n.path}
                  className="p-2 bg-orange-900/20 rounded border-l-2 border-orange-500"
                >
                  <div className="text-orange-400 font-bold mb-1">
                    HEAVY COMPONENT
                  </div>
                  <div>
                    `{n.name}` imports heavy libs. Use `next/dynamic` for lazy
                    load.
                  </div>
                </div>
              ))}
            {nodes
              .filter((n) => n.isCircular)
              .slice(0, 1)
              .map((n) => (
                <div
                  key={n.path}
                  className="p-2 bg-red-900/20 rounded border-l-2 border-red-500"
                >
                  <div className="text-red-400 font-bold mb-1">
                    CIRCULAR LOOP
                  </div>
                  <div>
                    `{n.name}` is part of a dependency loop. Refactor to
                    stabilize.
                  </div>
                </div>
              ))}
            {nodes
              .filter((n) => n.size > 20000)
              .slice(0, 1)
              .map((n) => (
                <div
                  key={n.path}
                  className="p-2 bg-blue-900/20 rounded border-l-2 border-blue-500"
                >
                  <div className="text-blue-400 font-bold mb-1">SIZE ALERT</div>
                  <div>
                    `{n.name}` is oversized ({formatSize(n.size)}). Consider
                    splitting logic.
                  </div>
                </div>
              ))}
            {nodes.length === 0 && (
              <div className="text-white/30 italic">
                No hints - Scan a project to get tips.
              </div>
            )}
            {nodes.length > 0 &&
              nodes.filter((n) => n.inDegree === 0 || n.isHeavy || n.isCircular)
                .length === 0 && (
                <div className="text-green-400 italic">
                  ✨ Your codebase looks optimized!
                </div>
              )}
          </div>
        </div>
      </div>

      <DirectoryPicker
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        onSelect={(path) => {
          setProjectPath(path);
          setIsPickerOpen(false);
        }}
      />

      <canvas
        ref={canvasRef}
        className="block cursor-move"
        onMouseDown={(e) => {
          isDragging.current = true;
          lastMousePos.current = { x: e.clientX, y: e.clientY };
        }}
        onMouseMove={(e) => {
          if (isDragging.current) {
            const dx = e.clientX - lastMousePos.current.x;
            const dy = e.clientY - lastMousePos.current.y;
            setCamera((c) => ({ x: c.x + dx, y: c.y + dy }));
            lastMousePos.current = { x: e.clientX, y: e.clientY };
          }
        }}
        onMouseUp={() => (isDragging.current = false)}
        onClick={(e) => {
          const rect = canvasRef.current?.getBoundingClientRect();
          if (!rect) return;
          const mouseX =
            (e.clientX - rect.left - rect.width / 2 - camera.x) / zoom;
          const mouseY =
            (e.clientY - rect.top - rect.height / 2 - camera.y) / zoom;

          const clickedNode = nodes.find(
            (n) =>
              Math.sqrt((n.x - mouseX) ** 2 + (n.y - mouseY) ** 2) <
              n.radius + 10,
          );
          setSelectedNodeId(clickedNode ? clickedNode.path : null);
        }}
      />

      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2 z-50 pointer-events-none">
        {selectedNodeId && nodes.find((n) => n.path === selectedNodeId) && (
          <div className="bg-black/90 p-5 border border-purple-500/50 rounded-xl font-mono text-xs text-white backdrop-blur-2xl shadow-2xl mb-2 pointer-events-auto min-w-[280px]">
            <div className="flex justify-between items-start mb-3">
              <h3 className="text-purple-400 font-bold text-sm uppercase tracking-wider">
                Node Details
              </h3>
              <button
                onClick={() => setSelectedNodeId(null)}
                className="text-white/50 hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>
            {(() => {
              const node = nodes.find((n) => n.path === selectedNodeId)!;
              return (
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-white/50">Name:</span>{" "}
                    <span className="font-bold">{node.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">Layer:</span>{" "}
                    <span className="capitalize" style={{ color: node.color }}>
                      {node.layer}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-white/50">Size:</span>{" "}
                    <span className="text-blue-400">
                      {formatSize(node.size)} ({node.lineCount} lines)
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-4 py-3 border-y border-white/5">
                    <div className="text-center">
                      <div className="text-[10px] text-white/40 mb-1">
                        STABILITY
                      </div>
                      <div className="text-green-400 font-bold">
                        {node.inDegree}{" "}
                        <span className="text-[9px] font-normal text-white/30">
                          In
                        </span>
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-[10px] text-white/40 mb-1">
                        COUPLING
                      </div>
                      <div className="text-orange-400 font-bold">
                        {node.outDegree}{" "}
                        <span className="text-[9px] font-normal text-white/30">
                          Out
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-white/50">Logic Complexity:</span>{" "}
                    <span
                      className={
                        node.controlFlowScore && node.controlFlowScore > 20
                          ? "text-red-400"
                          : "text-white"
                      }
                    >
                      {node.controlFlowScore || 0} pts
                    </span>
                  </div>

                  {node.hookCount !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-white/50">Hooks Density:</span>{" "}
                      <span>{node.hookCount} calls</span>
                    </div>
                  )}

                  {node.inDegree > 3 &&
                    node.controlFlowScore &&
                    node.controlFlowScore > 15 && (
                      <div className="mt-2 p-2 bg-red-950/30 border border-red-500/30 rounded text-red-300 text-[10px] flex items-center gap-2">
                        <span className="text-xs">⚠️</span> CRITICAL MAINTENANCE
                        RISK
                      </div>
                    )}

                  <div className="mt-3 pt-3 text-[10px] text-white/40 break-all leading-relaxed">
                    PATH: {node.path}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
        <div className="bg-black/80 p-4 border border-white/10 rounded-xl font-mono text-xs text-white backdrop-blur-xl shadow-2xl">
          <h3 className="text-purple-400 font-bold mb-3 flex items-center gap-2">
            <span className="text-lg">⚛️</span> SYSTEM ARCHITECTURE
          </h3>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#e74c3c]"></div>
              <span>Pages & Entrypoints</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#3498db]"></div>
              <span>Components</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#f1c40f]"></div>
              <span>Hooks</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-[#2ecc71]"></div>
              <span>Utils & Logic</span>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-white/50 space-y-1">
            <div>Size: Node Radius (Weight Proportional)</div>
            <div>Layout: Orbit by layer</div>
            <div>
              Nodes: {nodes.length} | Deps: {links.length}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute top-4 left-4">
        <Link
          href="/"
          className="text-blue-400 font-mono hover:underline text-xs flex items-center gap-2"
        >
          <span>←</span> Return to Base
        </Link>
      </div>
    </div>
  );
}
