import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    let targetPath = searchParams.get("path");

    // Default to Home directory if no path provided
    if (!targetPath) {
      targetPath = os.homedir();
    }

    // Resolve ~ to home dir
    if (targetPath.startsWith("~")) {
      targetPath = path.join(os.homedir(), targetPath.slice(1));
    }

    // Security check: ensure path exists
    if (!fs.existsSync(targetPath)) {
      return NextResponse.json(
        { error: "Path does not exist" },
        { status: 404 },
      );
    }

    const stats = fs.statSync(targetPath);
    if (!stats.isDirectory()) {
      return NextResponse.json(
        { error: "Path is not a directory" },
        { status: 400 },
      );
    }

    const entries = fs.readdirSync(targetPath, { withFileTypes: true });

    const directories = entries
      .filter((entry) => {
        // Only show directories and hide common hidden/noise folders
        const isHidden = entry.name.startsWith(".");
        const isNoise = ["node_modules", "dist", ".next", ".git"].includes(
          entry.name,
        );
        return entry.isDirectory() && !isHidden && !isNoise;
      })
      .map((entry) => ({
        name: entry.name,
        path: path.join(targetPath!, entry.name),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({
      currentPath: targetPath,
      parentPath: path.dirname(targetPath),
      directories,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
