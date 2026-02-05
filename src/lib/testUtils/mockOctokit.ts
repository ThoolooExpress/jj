/**
 * Mock factory for Octokit GitHub API client
 */

import type { Octokit } from "octokit";

export interface PullRequestData {
  number: number;
  title: string;
  body?: string | null;
  draft: boolean;
  html_url: string;
  base: { ref: string };
  head: { ref: string };
  state?: string;
}

export interface MockOctokitConfig {
  existingPRs?: Map<string, PullRequestData>;
  onCreatePR?: (params: {
    owner: string;
    repo: string;
    title: string;
    body?: string;
    head: string;
    base: string;
    draft: boolean;
  }) => void;
  onUpdatePR?: (params: {
    owner: string;
    repo: string;
    pull_number: number;
    base?: string;
    title?: string;
    body?: string;
  }) => void;
  onCreateComment?: (params: {
    owner: string;
    repo: string;
    issue_number: number;
    body: string;
  }) => void;
  onUpdateComment?: (params: {
    owner: string;
    repo: string;
    comment_id: number;
    body: string;
  }) => void;
  createPRShouldFail?: boolean;
  updatePRShouldFail?: boolean;
  nextPRNumber?: number;
}

/**
 * Create a mock Octokit instance for testing
 *
 * @param config Configuration for the mock behavior
 * @returns A mock Octokit instance
 */
export function createMockOctokit(
  config: MockOctokitConfig = {},
): Partial<Octokit> {
  const {
    existingPRs = new Map(),
    onCreatePR,
    onUpdatePR,
    onCreateComment,
    onUpdateComment,
    createPRShouldFail = false,
    updatePRShouldFail = false,
  } = config;

  let prCounter = config.nextPRNumber ?? 1000;
  const createdPRs = new Map<number, PullRequestData>();
  const comments = new Map<number, Array<{ id: number; body: string }>>();
  let commentIdCounter = 5000;

  return {
    rest: {
      pulls: {
        list: async ({ owner, repo, head, state }: { owner: string; repo: string; head?: string; state?: string }) => {
          // Find PRs matching the head branch
          const results: PullRequestData[] = [];

          // Check existing PRs
          for (const [_bookmarkName, pr] of existingPRs.entries()) {
            if (head && pr.head.ref === head.split(":")[1]) {
              if (!state || pr.state === state) {
                results.push(pr);
              }
            }
          }

          // Check created PRs
          for (const pr of createdPRs.values()) {
            if (head && pr.head.ref === head.split(":")[1]) {
              if (!state || pr.state === state) {
                results.push(pr);
              }
            }
          }

          return { data: results } as any;
        },

        get: async ({ owner, repo, pull_number }: { owner: string; repo: string; pull_number: number }) => {
          // Check existing PRs first
          for (const pr of existingPRs.values()) {
            if (pr.number === pull_number) {
              return { data: pr } as any;
            }
          }

          // Check created PRs
          const pr = createdPRs.get(pull_number);
          if (pr) {
            return { data: pr } as any;
          }

          throw new Error(`PR #${pull_number} not found`);
        },

        create: async ({ owner, repo, title, body, head, base, draft }: { owner: string; repo: string; title: string; body?: string; head: string; base: string; draft?: boolean }) => {
          if (createPRShouldFail) {
            throw new Error("Mock create PR failed (configured to fail)");
          }

          if (onCreatePR) {
            onCreatePR({ owner, repo, title, body, head, base, draft: draft ?? false });
          }

          const prNumber = prCounter++;
          const newPR: PullRequestData = {
            number: prNumber,
            title,
            body: body ?? null,
            draft: draft ?? false,
            html_url: `https://github.com/${owner}/${repo}/pull/${prNumber}`,
            base: { ref: base },
            head: { ref: head },
            state: "open",
          };

          createdPRs.set(prNumber, newPR);

          return { data: newPR } as any;
        },

        update: async ({ owner, repo, pull_number, base, title, body }: { owner: string; repo: string; pull_number: number; base?: string; title?: string; body?: string }) => {
          if (updatePRShouldFail) {
            throw new Error("Mock update PR failed (configured to fail)");
          }

          if (onUpdatePR) {
            onUpdatePR({ owner, repo, pull_number, base, title, body });
          }

          // Find the PR to update
          let pr = createdPRs.get(pull_number);
          if (!pr) {
            // Check existing PRs
            for (const existingPR of existingPRs.values()) {
              if (existingPR.number === pull_number) {
                pr = existingPR;
                break;
              }
            }
          }

          if (!pr) {
            throw new Error(`PR #${pull_number} not found`);
          }

          // Update the PR
          const updatedPR: PullRequestData = {
            ...pr,
            base: base ? { ref: base } : pr.base,
            title: title ?? pr.title,
            body: body !== undefined ? body : pr.body,
          };

          createdPRs.set(pull_number, updatedPR);

          return { data: updatedPR } as any;
        },
      },

      issues: {
        listComments: async ({ owner, repo, issue_number }: { owner: string; repo: string; issue_number: number }) => {
          const prComments = comments.get(issue_number) || [];
          return {
            data: prComments.map((c) => ({
              id: c.id,
              body: c.body,
            })),
          } as any;
        },

        createComment: async ({ owner, repo, issue_number, body }: { owner: string; repo: string; issue_number: number; body: string }) => {
          if (onCreateComment) {
            onCreateComment({ owner, repo, issue_number, body });
          }

          const commentId = commentIdCounter++;
          const comment = { id: commentId, body };

          if (!comments.has(issue_number)) {
            comments.set(issue_number, []);
          }
          comments.get(issue_number)!.push(comment);

          return { data: comment } as any;
        },

        updateComment: async ({ owner, repo, comment_id, body }: { owner: string; repo: string; comment_id: number; body: string }) => {
          if (onUpdateComment) {
            onUpdateComment({ owner, repo, comment_id, body });
          }

          // Find and update the comment
          for (const [issueNumber, issueComments] of comments.entries()) {
            const comment = issueComments.find((c) => c.id === comment_id);
            if (comment) {
              comment.body = body;
              return { data: comment } as any;
            }
          }

          throw new Error(`Comment #${comment_id} not found`);
        },
      },
    } as any,
  } as Partial<Octokit>;
}

/**
 * Create a spy that tracks GitHub API operations
 */
export function createGitHubSpy(): {
  createdPRs: Array<{
    title: string;
    head: string;
    base: string;
    draft: boolean;
  }>;
  updatedPRs: Array<{ pull_number: number; base: string }>;
  prUpdates: Array<{
    pull_number: number;
    title?: string;
    body?: string;
  }>;
  createdComments: Array<{ issue_number: number; body: string }>;
  updatedComments: Array<{ comment_id: number; body: string }>;
  getPRUpdates: () => Array<{
    pull_number: number;
    title?: string;
    body?: string;
  }>;
  reset: () => void;
} {
  const spy = {
    createdPRs: [] as Array<{
      title: string;
      head: string;
      base: string;
      draft: boolean;
    }>,
    updatedPRs: [] as Array<{ pull_number: number; base: string }>,
    prUpdates: [] as Array<{
      pull_number: number;
      title?: string;
      body?: string;
    }>,
    createdComments: [] as Array<{ issue_number: number; body: string }>,
    updatedComments: [] as Array<{ comment_id: number; body: string }>,
    getPRUpdates: () => spy.prUpdates,
    reset: () => {
      spy.createdPRs.length = 0;
      spy.updatedPRs.length = 0;
      spy.prUpdates.length = 0;
      spy.createdComments.length = 0;
      spy.updatedComments.length = 0;
    },
  };

  return spy;
}
