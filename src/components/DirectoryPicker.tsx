"use client";

import { useState, useEffect } from "react";

interface Directory {
  name: string;
  path: string;
}

interface DirectoryPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (path: string) => void;
}

export default function DirectoryPicker({
  isOpen,
  onClose,
  onSelect,
}: DirectoryPickerProps) {
  const [currentPath, setCurrentPath] = useState<string>("");
  const [parentPath, setParentPath] = useState<string>("");
  const [directories, setDirectories] = useState<Directory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchDirs = async (path?: string) => {
    setLoading(true);
    setError("");
    try {
      const url = path
        ? `/api/list-dirs?path=${encodeURIComponent(path)}`
        : "/api/list-dirs";
      const res = await fetch(url);
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      setCurrentPath(data.currentPath);
      setParentPath(data.parentPath);
      setDirectories(data.directories);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDirs();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-[#161b22] border border-white/10 rounded-2xl w-full max-w-2xl flex flex-col max-h-[80vh] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex justify-between items-center bg-[#0d1117]">
          <div>
            <h2 className="text-white font-bold text-lg">
              📁 Select Project Directory
            </h2>
            <div className="text-white/50 text-xs font-mono mt-1 break-all">
              {currentPath}
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/50 hover:text-white p-2"
          >
            &times;
          </button>
        </div>

        {/* Browser Content */}
        <div className="flex-1 overflow-y-auto p-2 scrollbar-thin scrollbar-thumb-white/10">
          {error && (
            <div className="p-4 text-red-400 text-sm font-mono">
              Error: {error}
            </div>
          )}

          {loading ? (
            <div className="p-8 text-center text-white/50 animate-pulse font-mono">
              Scanning Sector...
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1">
              {/* Parent Directory Link */}
              {currentPath !== parentPath && (
                <button
                  onClick={() => fetchDirs(parentPath)}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 text-blue-400 font-mono text-sm transition-colors text-left"
                >
                  <span className="text-xl">⤴</span> .. (Parent Directory)
                </button>
              )}

              {/* Directory List */}
              {directories.length === 0 && !error && (
                <div className="p-8 text-center text-white/30 text-sm font-mono">
                  No subdirectories found.
                </div>
              )}

              {directories.map((dir) => (
                <button
                  key={dir.path}
                  onClick={() => fetchDirs(dir.path)}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 text-white/80 hover:text-white font-mono text-sm transition-colors text-left group"
                >
                  <span className="text-blue-500 group-hover:scale-110 transition-transform">
                    📁
                  </span>
                  <span className="flex-1 truncate">{dir.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 flex justify-between items-center bg-[#0d1117]">
          <div className="text-[10px] text-white/30 font-mono italic">
            Select the root folder of your project to begin analysis.
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-mono text-white/50 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => onSelect(currentPath)}
              className="px-6 py-2 rounded-full text-xs font-mono bg-blue-600 text-white hover:bg-blue-500 shadow-lg shadow-blue-900/40 transition-all font-bold"
            >
              Select Current Folder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
