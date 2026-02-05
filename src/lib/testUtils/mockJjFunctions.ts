/**
 * Mock factory for JjFunctions interface
 */

import type { JjFunctions } from "../jjUtils.js";
import type { Bookmark, LogEntry } from "../jjTypes.js";

export interface MockJjConfig {
  bookmarks?: Bookmark[];
  logEntries?: LogEntry[];
  remotes?: Array<{ name: string; url: string }>;
  defaultBranch?: string;
  gitFetchShouldFail?: boolean;
  pushBookmarkShouldFail?: boolean;
  onPushBookmark?: (bookmarkName: string, remote: string) => void;
}

/**
 * Create a mock JjFunctions instance for testing
 *
 * @param config Configuration for the mock behavior
 * @returns A mock JjFunctions instance
 */
export function createMockJjFunctions(config: MockJjConfig = {}): JjFunctions {
  const {
    bookmarks = [],
    logEntries = [],
    remotes = [{ name: "origin", url: "https://github.com/test/repo.git" }],
    defaultBranch = "main",
    gitFetchShouldFail = false,
    pushBookmarkShouldFail = false,
    onPushBookmark,
  } = config;

  return {
    gitFetch: () => {
      if (gitFetchShouldFail) {
        return Promise.reject(
          new Error("Mock git fetch failed (configured to fail)"),
        );
      }
      return Promise.resolve();
    },

    getMyBookmarks: () => {
      return Promise.resolve(bookmarks);
    },

    getBranchChangesPaginated: (_from: string, to: string) => {
      // Find all log entries up to the 'to' commit
      const result: LogEntry[] = [];
      const toEntry = logEntries.find((entry) => entry.changeId === to);

      if (!toEntry) {
        return Promise.resolve([]);
      }

      // Simple implementation: return entries that match or are ancestors
      // This is a simplified version for testing purposes
      const visited = new Set<string>();
      const queue: string[] = [to];

      while (queue.length > 0) {
        const current = queue.shift()!;
        if (visited.has(current)) continue;
        visited.add(current);

        const entry = logEntries.find((e) => e.changeId === current);
        if (entry) {
          result.push(entry);
          // Add parents to queue
          entry.parents.forEach((parentCommitId) => {
            const parentEntry = logEntries.find(
              (e) => e.commitId === parentCommitId,
            );
            if (parentEntry && !visited.has(parentEntry.changeId)) {
              queue.push(parentEntry.changeId);
            }
          });
        }
      }

      return Promise.resolve(result);
    },

    getGitRemoteList: () => {
      return Promise.resolve(remotes);
    },

    getDefaultBranch: () => {
      return Promise.resolve(defaultBranch);
    },

    pushBookmark: (bookmarkName: string, remote: string) => {
      if (pushBookmarkShouldFail) {
        return Promise.reject(
          new Error(
            `Mock push bookmark failed for ${bookmarkName} to ${remote}`,
          ),
        );
      }

      // Call callback if provided
      if (onPushBookmark) {
        onPushBookmark(bookmarkName, remote);
      }

      return Promise.resolve();
    },

    setDescription: (_bookmark: string, _description: string) => {
      return Promise.resolve();
    },
  };
}

/**
 * Create a spy that tracks push operations
 */
export function createPushSpy(): {
  spy: (bookmarkName: string, remote: string) => void;
  getPushedBookmarks: () => Array<{ bookmarkName: string; remote: string }>;
  reset: () => void;
} {
  const pushed: Array<{ bookmarkName: string; remote: string }> = [];

  return {
    spy: (bookmarkName: string, remote: string) => {
      pushed.push({ bookmarkName, remote });
    },
    getPushedBookmarks: () => pushed,
    reset: () => {
      pushed.length = 0;
    },
  };
}
