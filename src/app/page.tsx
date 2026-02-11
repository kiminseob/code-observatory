"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const [repoUrl, setRepoUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl) return;

    // Parse owner/repo from URL or string
    let owner, repo;

    // Support "https://github.com/owner/repo" or "owner/repo"
    const cleanUrl = repoUrl
      .replace("https://github.com/", "")
      .replace(/\/$/, "");
    const parts = cleanUrl.split("/");

    if (parts.length >= 2) {
      owner = parts[0];
      repo = parts[1];
    } else {
      alert("Invalid format. Use 'owner/repo' or full GitHub URL.");
      return;
    }

    setLoading(true);
    // Navigate to visualization page (we'll pass data via query or just use the route params)
    router.push(`/galaxy/${owner}/${repo}`);
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0d1117] text-white p-4 relative overflow-hidden">
      {/* Background Stars (CSS Animation placeholder) */}
      <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] opacity-20 animate-pulse"></div>

      <div className="z-10 text-center max-w-2xl w-full">
        <h1 className="text-6xl font-bold mb-2 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500 tracking-tight">
          Git Galaxy
        </h1>
        <p className="text-[#8b949e] mb-12 text-xl font-mono">
          Visualizing your code universe.
        </p>

        <form
          onSubmit={handleSubmit}
          className="w-full flex flex-col space-y-4"
        >
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-purple-600 rounded-lg blur opacity-25 group-hover:opacity-75 transition duration-1000 group-hover:duration-200"></div>
            <input
              type="text"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="github.com/facebook/react"
              className="relative w-full bg-[#161b22] border border-[#30363d] text-white p-6 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-lg shadow-xl"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#238636] hover:bg-[#2ea043] text-white font-bold py-4 px-8 rounded-lg transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
          >
            {loading ? (
              <span className="flex items-center justify-center space-x-2">
                <span className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full"></span>
                <span>Warping...</span>
              </span>
            ) : (
              "Explore Galaxy"
            )}
          </button>
        </form>

        <div className="mt-12 flex justify-center space-x-4 text-sm text-[#8b949e] font-mono">
          <span>Try:</span>
          <button
            onClick={() => setRepoUrl("facebook/react")}
            className="hover:text-blue-400 underline"
          >
            facebook/react
          </button>
          <button
            onClick={() => setRepoUrl("vercel/next.js")}
            className="hover:text-blue-400 underline"
          >
            vercel/next.js
          </button>
          <button
            onClick={() => setRepoUrl("threejs/three.js")}
            className="hover:text-blue-400 underline"
          >
            threejs/three.js
          </button>
        </div>
      </div>

      <footer className="absolute bottom-4 text-[#484f58] text-xs font-mono">
        Powered by GitHub API & Force-Directed Graph
      </footer>
    </main>
  );
}
