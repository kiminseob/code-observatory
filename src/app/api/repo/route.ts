import { Octokit } from "octokit";
import { NextResponse } from "next/server";

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

// Mock Generator
function generateMockGalaxy(owner: string, repo: string) {
  const files = [];
  const folders = [
    "src",
    "components",
    "pages",
    "utils",
    "hooks",
    "styles",
    "assets",
  ];

  // Root files
  files.push({
    path: "package.json",
    type: "blob",
    size: 1000,
    lastModified: Date.now(),
  });
  files.push({
    path: "README.md",
    type: "blob",
    size: 5000,
    lastModified: Date.now() - 1000000,
  });
  files.push({
    path: "tsconfig.json",
    type: "blob",
    size: 500,
    lastModified: Date.now() - 500000,
  });

  // Generate folders and files
  folders.forEach((folder) => {
    files.push({
      path: folder,
      type: "tree",
      size: 0,
      lastModified: Date.now(),
    });
    const fileCount = Math.floor(Math.random() * 10) + 5;

    for (let i = 0; i < fileCount; i++) {
      const ext = Math.random() > 0.5 ? "tsx" : "ts";
      // Random last modified: 80% old (Cold), 20% recent (Hot)
      const isRecent = Math.random() < 0.2;
      const daysAgo = isRecent
        ? Math.floor(Math.random() * 7)
        : Math.floor(Math.random() * 365);
      const lastModified = Date.now() - daysAgo * 24 * 60 * 60 * 1000;

      files.push({
        path: `${folder}/File${i}.${ext}`,
        type: "blob",
        size: Math.floor(Math.random() * 10000) + 100,
        lastModified,
      });
    }
  });

  return {
    meta: {
      owner,
      repo,
      branch: "mock-branch",
      total_files: files.length,
      isMock: true,
    },
    files,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const owner = searchParams.get("owner");
  const repo = searchParams.get("repo");

  if (!owner || !repo) {
    return NextResponse.json(
      { error: "Missing owner or repo" },
      { status: 400 },
    );
  }

  try {
    // Attempt real API call
    console.log(`[API] Fetching repo: ${owner}/${repo}`);

    // Check limit first (optional optimization, but let's just try-catch)
    const { data: repoData } = await octokit.request(
      "GET /repos/{owner}/{repo}",
      {
        owner,
        repo,
      },
    );

    const defaultBranch = repoData.default_branch;

    const { data: treeData } = await octokit.request(
      "GET /repos/{owner}/{repo}/git/trees/{tree_sha}",
      {
        owner,
        repo,
        tree_sha: defaultBranch,
        recursive: "1",
      },
    );

    // Fetch Top Contributors
    const { data: contributorsData } = await octokit.request(
      "GET /repos/{owner}/{repo}/contributors",
      {
        owner,
        repo,
        per_page: 20,
      },
    );

    const contributors = contributorsData.map((c) => ({
      login: c.login,
      avatar_url: c.avatar_url,
    }));

    console.log(`[API] Fetched ${treeData.tree.length} files`);

    const files = treeData.tree.map((item) => ({
      path: item.path,
      mode: item.mode,
      type: item.type,
      size: item.size,
      sha: item.sha,
    }));

    return NextResponse.json({
      meta: {
        owner,
        repo,
        branch: defaultBranch,
        total_files: files.length,
      },
      files,
      contributors,
    });
  } catch (error: any) {
    console.warn(
      `[API] GitHub API Error (${error.message || "Unknown"}). Falling back to Mock.`,
    );

    // Fallback to Mock Data on ANY error (Rate limit, 404, etc)
    const mockData = generateMockGalaxy(owner, repo);
    return NextResponse.json(mockData);
  }
}
