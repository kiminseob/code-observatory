import { Octokit } from "octokit";

interface CommitData {
  id: string;
  message: string;
  author: string;
  url: string;
  lines: number;
}

interface GitHubEvent {
  type: string;
  payload: {
    commits?: Array<{
      sha: string;
      message: string;
      url: string;
    }>;
  };
  actor: {
    display_login: string;
  };
}

const octokit = new Octokit();
// const REPO_OWNERS = ["facebook", "google", "microsoft", "vercel", "airbnb", "netflix"];

let commitQueue: CommitData[] = [];

export async function fetchCommits() {
  try {
    const { data } = await octokit.request("GET /events", {
      per_page: 50,
      headers: {
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });

    // Cast data to known structure (partially)
    const events = data as unknown as GitHubEvent[];

    events.forEach((event) => {
      if (
        event.type === "PushEvent" &&
        event.payload &&
        event.payload.commits
      ) {
        event.payload.commits.forEach((commit) => {
          if (!commitQueue.find((c) => c.id === commit.sha)) {
            commitQueue.push({
              id: commit.sha,
              message: commit.message,
              author: event.actor.display_login,
              url: commit.url,
              lines: Math.floor(Math.random() * 100) + 1,
            });
          }
        });
      }
    });

    if (commitQueue.length > 100) {
      commitQueue = commitQueue.slice(-100);
    }

    // console.log(`[CommitFetcher] Fetched ${commitQueue.length} commits.`);
  } catch (error) {
    console.error("[CommitFetcher] Error fetching commits:", error);
  }
}

export function getLatestCommit(): CommitData | null {
  if (commitQueue.length === 0) return null;
  return commitQueue.shift() || null;
}
