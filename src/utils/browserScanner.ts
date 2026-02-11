"use client";

interface NodeData {
  id: string;
  name: string;
  complexity: number;
  size: number;
  hookCount: number;
  exportCount: number;
  lineCount: number;
  controlFlowScore: number;
  inDegree: number;
  outDegree: number;
  isHeavy: boolean;
  isCircular: boolean;
  layer: "page" | "component" | "hook" | "util" | "other";
}

interface DependencyGraph {
  nodes: NodeData[];
  links: { source: string; target: string }[];
}

export async function scanLocalDirectory(
  directoryHandle: FileSystemDirectoryHandle,
): Promise<DependencyGraph> {
  const nodes: Map<string, NodeData> = new Map();
  const links: { source: string; target: string }[] = [];
  const fileRegistry: Map<string, string> = new Map(); // name -> id

  async function recursiveScan(
    handle: FileSystemDirectoryHandle,
    currentPath: string = "",
  ) {
    for await (const entry of (handle as any).values()) {
      const entryPath = currentPath
        ? `${currentPath}/${entry.name}`
        : entry.name;

      if (entry.kind === "directory") {
        if (
          ["node_modules", ".git", ".next", "dist", "out", "build"].includes(
            entry.name,
          )
        )
          continue;
        await recursiveScan(entry, entryPath);
      } else if (entry.kind === "file") {
        if (!entry.name.match(/\.(tsx|ts|jsx|js)$/)) continue;

        const file = await entry.getFile();
        const content = await file.text();
        const id = entryPath;

        // Deep Analysis
        const hookCount = (content.match(/use[A-Z][a-zA-Z]+/g) || []).length;
        const exportCount = (content.match(/export\s+/g) || []).length;
        const lineCount = content.split("\n").length;

        // Control flow complexity score
        const controlFlowScore = (
          content.match(
            /\b(if|switch|for|while|map|filter|reduce|catch|case)\b/g,
          ) || []
        ).length;

        // Heavy library detection
        const isHeavy = /\b(three|framer-motion|d3|canvas|chart\.js)\b/i.test(
          content,
        );

        let layer: NodeData["layer"] = "component";
        if (entryPath.includes("/pages/") || entryPath.includes("/app/"))
          layer = "page";
        else if (entry.name.startsWith("use") || entryPath.includes("/hooks/"))
          layer = "hook";
        else if (entryPath.includes("/utils/") || entryPath.includes("/lib/"))
          layer = "util";
        else if (!entry.name.match(/\.[tj]sx$/)) layer = "util";

        nodes.set(id, {
          id,
          name: entry.name,
          complexity: 0,
          inDegree: 0,
          outDegree: 0,
          size: file.size,
          hookCount,
          exportCount,
          lineCount,
          controlFlowScore,
          isHeavy,
          isCircular: false, // Default to false, updated by DFS later
          layer,
        });

        // Comprehensive Registry to handle Barrel files & Prevents Collisions
        fileRegistry.set(id, id); // map full path to itself
        fileRegistry.set(entryPath.replace(/\.[tj]sx?$/, ""), id); // map path without extension
        fileRegistry.set(entry.name, id); // map filename

        // If it's an index file, registry the directory name as a pointer to this file
        if (entry.name.startsWith("index.")) {
          const dirPath = currentPath || ".";
          fileRegistry.set(dirPath, id);
          const dirParts = dirPath.split("/");
          const folderName = dirParts[dirParts.length - 1];
          // Also map the folder name to this index file (e.g., 'components' -> 'components/index.ts')
          if (folderName) fileRegistry.set(folderName, id);
        }

        // Improved Import Detection (Handles relative and internal aliases)
        const importMatches = content.matchAll(
          /(?:import|from|require)\s+['"](.*)['"]/g,
        );
        for (const match of importMatches) {
          const importPath = match[1];
          if (
            importPath.startsWith(".") ||
            importPath.startsWith("@/") ||
            importPath.startsWith("src/")
          ) {
            links.push({
              source: id,
              targetRaw: importPath,
            } as any);
          }
        }
      }
    }
  }

  await recursiveScan(directoryHandle);

  // Resolution Phase
  const finalLinks: { source: string; target: string }[] = [];
  const entryPointFiles = [
    "page",
    "layout",
    "route",
    "loading",
    "error",
    "not-found",
    "global-error",
    "template",
  ];

  links.forEach((link: any) => {
    const raw = link.targetRaw;
    if (!raw) return;

    // Resolution Strategy:
    // 1. Try exact match from registry (handle aliases)
    // 2. Try basename match
    // 3. Try directory match (for index files)
    const parts = raw.split("/");
    const lastPart = parts[parts.length - 1];
    const cleanRaw = raw.replace(/^(@\/|src\/)/, "");

    const targetId =
      fileRegistry.get(cleanRaw) ||
      fileRegistry.get(raw) ||
      fileRegistry.get(lastPart);

    if (targetId && targetId !== link.source) {
      finalLinks.push({ source: link.source, target: targetId });

      const sourceNode = nodes.get(link.source);
      const targetNode = nodes.get(targetId);

      if (sourceNode) sourceNode.outDegree++;
      if (targetNode) {
        targetNode.inDegree++;
        targetNode.complexity++; // Maintain legacy complexity
      }
    }
  });

  // Circular Dependency Detection (Simple DFS)
  const visited = new Set<string>();
  const recStack = new Set<string>();

  function hasCycle(nodeId: string): boolean {
    visited.add(nodeId);
    recStack.add(nodeId);

    const neighbors = finalLinks
      .filter((l) => l.source === nodeId)
      .map((l) => l.target);
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (hasCycle(neighbor)) return true;
      } else if (recStack.has(neighbor)) {
        return true;
      }
    }

    recStack.delete(nodeId);
    return false;
  }

  nodes.forEach((node, id) => {
    // Check if it's a framework entry point
    const baseName = node.name.split(".")[0];
    const isNextEntry = entryPointFiles.includes(baseName);

    // We treat entry points as having a virtual incoming dependency to avoid tagging them as ghosts
    if (isNextEntry) {
      node.inDegree = Math.max(node.inDegree, 1);
    }

    visited.clear();
    recStack.clear();
    if (hasCycle(id)) {
      node.isCircular = true;
    }
  });

  return {
    nodes: Array.from(nodes.values()),
    links: finalLinks,
  };
}
