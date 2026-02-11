import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function GET() {
  const rootDir = process.cwd();
  const files: any[] = [];

  function walk(dir: string, currentPath: string = "") {
    const list = fs.readdirSync(dir);
    list.forEach((item) => {
      if (item === "node_modules" || item === ".git" || item === ".next")
        return;

      const fullPath = path.join(dir, item);
      const relativePath = path.join(currentPath, item);
      const stats = fs.statSync(fullPath);

      files.push({
        path: relativePath,
        type: stats.isDirectory() ? "tree" : "blob",
        size: stats.size,
        lastModified: stats.mtimeMs,
      });

      if (stats.isDirectory()) {
        walk(fullPath, relativePath);
      }
    });
  }

  try {
    walk(rootDir);
    return NextResponse.json({
      meta: {
        owner: "local",
        repo: path.basename(rootDir),
        total_files: files.length,
        isLocal: true,
      },
      files,
      contributors: [
        {
          login: "You (Local User)",
          avatar_url: "https://github.com/identicons/local.png",
        },
      ],
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
