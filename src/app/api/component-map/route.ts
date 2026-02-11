import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const customPath = searchParams.get("path");

  const rootDir = customPath || process.cwd();

  // Validate path existence
  if (!fs.existsSync(rootDir)) {
    return NextResponse.json(
      { error: `Path does not exist: ${rootDir}` },
      { status: 404 },
    );
  }

  const nodes: {
    id: string;
    name: string;
    type: string;
    size: number;
    complexity?: number;
  }[] = [];
  const links: { source: string; target: string; type: string }[] = [];

  function analyzeDependencies(dir: string) {
    if (!fs.existsSync(dir)) return;
    const list = fs.readdirSync(dir);

    list.forEach((item) => {
      if (["node_modules", ".git", ".next", "public"].includes(item)) return;

      const fullPath = path.join(dir, item);
      const relativePath = path.relative(rootDir, fullPath);
      const stats = fs.statSync(fullPath);

      if (stats.isDirectory()) {
        analyzeDependencies(fullPath);
      } else if (item.match(/\.(tsx|jsx|ts|js)$/)) {
        // Component Node
        nodes.push({
          id: relativePath,
          name: item,
          type: "component",
          size: stats.size,
        });

        // Static Analysis for dependencies (imports)
        const content = fs.readFileSync(fullPath, "utf8");
        const importRegex =
          /import\s+.*?\s+from\s+['\"](\.?\.?\/[^'\"]+)['\"]/g;
        let match;

        while ((match = importRegex.exec(content)) !== null) {
          const importPath = match[1];
          // Resolve relative path
          const absoluteImportPath = path.resolve(
            path.dirname(fullPath),
            importPath,
          );

          // Try common extensions if not specified
          const extensions = [
            "",
            ".tsx",
            ".ts",
            ".jsx",
            ".js",
            "/index.tsx",
            "/index.ts",
          ];
          let resolvedPath = null;

          for (const ext of extensions) {
            const p = absoluteImportPath + ext;
            if (fs.existsSync(p) && !fs.statSync(p).isDirectory()) {
              resolvedPath = p;
              break;
            }
          }

          if (resolvedPath) {
            const targetRelativePath = path.relative(rootDir, resolvedPath);
            links.push({
              source: relativePath,
              target: targetRelativePath,
              type: "dependency",
            });
          }
        }
      }
    });
  }

  try {
    const srcPath = path.join(rootDir, "src");
    const targetPath = fs.existsSync(srcPath) ? srcPath : rootDir;
    analyzeDependencies(targetPath);

    // Add "Importance" score based on how many things depend on it
    const dependencyCount: Record<string, number> = {};
    links.forEach((l) => {
      dependencyCount[l.target] = (dependencyCount[l.target] || 0) + 1;
    });

    nodes.forEach((n) => {
      n.complexity = dependencyCount[n.id] || 0;
    });

    return NextResponse.json({
      meta: {
        projectName: path.basename(rootDir),
        totalComponents: nodes.length,
        totalDependencies: links.length,
      },
      nodes,
      links,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
