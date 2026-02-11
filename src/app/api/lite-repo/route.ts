import { Octokit } from "octokit";
import { NextResponse } from "next/server";

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN,
});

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
    // 1. Fetch Repository Metadata (Size, Stars, Default Branch)
    const { data: repoData } = await octokit.request(
      "GET /repos/{owner}/{repo}",
      {
        owner,
        repo,
      },
    );

    // 2. Fetch Contributors (Top 10 only for speed)
    const { data: contributors } = await octokit.request(
      "GET /repos/{owner}/{repo}/contributors",
      {
        owner,
        repo,
        per_page: 10,
      },
    );

    // 3. Fetch Root Contents Only (Non-recursive for speed)
    const { data: contents } = await octokit.request(
      "GET /repos/{owner}/{repo}/contents",
      {
        owner,
        repo,
      },
    );

    // Transform contents to simple file list
    const files = Array.isArray(contents)
      ? contents.map((item) => ({
          path: item.path,
          type: item.type === "dir" ? "tree" : "blob",
          size: item.size,
          sha: item.sha,
          url: item.url,
        }))
      : [];

    return NextResponse.json({
      meta: {
        owner,
        repo,
        branch: repoData.default_branch,
        stars: repoData.stargazers_count,
        size: repoData.size,
      },
      files,
      contributors: contributors.map((c) => ({
        login: c.login,
        avatar_url: c.avatar_url,
      })),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
