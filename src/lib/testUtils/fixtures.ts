/**
 * Reusable test data fixtures for jj-stack tests
 */

import type {
  Bookmark,
  LogEntry,
  ChangeGraph,
  BookmarkSegment,
  BranchStack,
} from "../jjTypes.js";

/**
 * Simple linear stack: A (trunk) -> B -> C
 * - bookmark1 on C
 * - bookmark2 on B
 */
export const simpleStack = {
  bookmarks: [
    {
      name: "bookmark1",
      commitId: "commit_c",
      changeId: "change_c",
      hasRemote: false,
      isSynced: false,
    },
    {
      name: "bookmark2",
      commitId: "commit_b",
      changeId: "change_b",
      hasRemote: false,
      isSynced: false,
    },
  ] as Bookmark[],

  logEntries: [
    {
      commitId: "commit_a",
      changeId: "change_a",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Change A (trunk)",
      description: "Change A (trunk)",
      parents: [],
      localBookmarks: [],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-01T10:00:00Z"),
      committedAt: new Date("2024-01-01T10:00:00Z"),
    },
    {
      commitId: "commit_b",
      changeId: "change_b",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Add feature B",
      description: "Add feature B\n\nImplements the first part of the feature.",
      parents: ["commit_a"],
      localBookmarks: ["bookmark2"],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-02T10:00:00Z"),
      committedAt: new Date("2024-01-02T10:00:00Z"),
    },
    {
      commitId: "commit_c",
      changeId: "change_c",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Add feature C",
      description: "Add feature C\n\nBuilds on top of feature B.",
      parents: ["commit_b"],
      localBookmarks: ["bookmark1"],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-03T10:00:00Z"),
      committedAt: new Date("2024-01-03T10:00:00Z"),
    },
  ] as LogEntry[],

  changeGraph: {
    bookmarks: new Map([
      [
        "bookmark1",
        {
          name: "bookmark1",
          commitId: "commit_c",
          changeId: "change_c",
          hasRemote: false,
          isSynced: false,
        },
      ],
      [
        "bookmark2",
        {
          name: "bookmark2",
          commitId: "commit_b",
          changeId: "change_b",
          hasRemote: false,
          isSynced: false,
        },
      ],
    ]),
    bookmarkToChangeId: new Map([
      ["bookmark1", "change_c"],
      ["bookmark2", "change_b"],
    ]),
    bookmarkedChangeAdjacencyList: new Map([["change_c", "change_b"]]),
    bookmarkedChangeIdToSegment: new Map([
      [
        "change_b",
        [
          {
            commitId: "commit_b",
            changeId: "change_b",
            authorName: "Test User",
            authorEmail: "test@example.com",
            descriptionFirstLine: "Add feature B",
            description: "Add feature B\n\nImplements the first part of the feature.",
            parents: ["commit_a"],
            localBookmarks: ["bookmark2"],
            remoteBookmarks: [],
            isCurrentWorkingCopy: false,
            authoredAt: new Date("2024-01-02T10:00:00Z"),
            committedAt: new Date("2024-01-02T10:00:00Z"),
          },
        ],
      ],
      [
        "change_c",
        [
          {
            commitId: "commit_c",
            changeId: "change_c",
            authorName: "Test User",
            authorEmail: "test@example.com",
            descriptionFirstLine: "Add feature C",
            description: "Add feature C\n\nBuilds on top of feature B.",
            parents: ["commit_b"],
            localBookmarks: ["bookmark1"],
            remoteBookmarks: [],
            isCurrentWorkingCopy: false,
            authoredAt: new Date("2024-01-03T10:00:00Z"),
            committedAt: new Date("2024-01-03T10:00:00Z"),
          },
        ],
      ],
    ]),
    stackLeafs: new Set(["change_c"]),
    stackRoots: new Set(["change_b"]),
    stacks: [],
    excludedBookmarkCount: 0,
  } as ChangeGraph,
};

/**
 * Complex branching stack: A -> B -> C
 *                              \-> D
 * - bookmark1 on C
 * - bookmark2 on D
 * - bookmark3 on B
 */
export const branchingStack = {
  bookmarks: [
    {
      name: "bookmark1",
      commitId: "commit_c",
      changeId: "change_c",
      hasRemote: false,
      isSynced: false,
    },
    {
      name: "bookmark2",
      commitId: "commit_d",
      changeId: "change_d",
      hasRemote: false,
      isSynced: false,
    },
    {
      name: "bookmark3",
      commitId: "commit_b",
      changeId: "change_b",
      hasRemote: false,
      isSynced: false,
    },
  ] as Bookmark[],

  logEntries: [
    {
      commitId: "commit_a",
      changeId: "change_a",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Change A (trunk)",
      description: "Change A (trunk)",
      parents: [],
      localBookmarks: [],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-01T10:00:00Z"),
      committedAt: new Date("2024-01-01T10:00:00Z"),
    },
    {
      commitId: "commit_b",
      changeId: "change_b",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Base change B",
      description: "Base change B",
      parents: ["commit_a"],
      localBookmarks: ["bookmark3"],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-02T10:00:00Z"),
      committedAt: new Date("2024-01-02T10:00:00Z"),
    },
    {
      commitId: "commit_c",
      changeId: "change_c",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Feature C",
      description: "Feature C (branch 1)",
      parents: ["commit_b"],
      localBookmarks: ["bookmark1"],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-03T10:00:00Z"),
      committedAt: new Date("2024-01-03T10:00:00Z"),
    },
    {
      commitId: "commit_d",
      changeId: "change_d",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Feature D",
      description: "Feature D (branch 2)",
      parents: ["commit_b"],
      localBookmarks: ["bookmark2"],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-03T11:00:00Z"),
      committedAt: new Date("2024-01-03T11:00:00Z"),
    },
  ] as LogEntry[],
};

/**
 * Stack with existing PRs
 * - bookmark1 has an open PR
 * - bookmark2 has a draft PR
 * - bookmark3 has no PR
 */
export const stackWithExistingPRs = {
  bookmarks: [
    {
      name: "bookmark1",
      commitId: "commit_c",
      changeId: "change_c",
      hasRemote: true,
      isSynced: true,
    },
    {
      name: "bookmark2",
      commitId: "commit_b",
      changeId: "change_b",
      hasRemote: true,
      isSynced: true,
    },
    {
      name: "bookmark3",
      commitId: "commit_a",
      changeId: "change_a",
      hasRemote: false,
      isSynced: false,
    },
  ] as Bookmark[],

  logEntries: [
    {
      commitId: "commit_a",
      changeId: "change_a",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "First change",
      description: "First change",
      parents: ["commit_trunk"],
      localBookmarks: ["bookmark3"],
      remoteBookmarks: [],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-01T10:00:00Z"),
      committedAt: new Date("2024-01-01T10:00:00Z"),
    },
    {
      commitId: "commit_b",
      changeId: "change_b",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Second change",
      description: "Second change",
      parents: ["commit_a"],
      localBookmarks: ["bookmark2"],
      remoteBookmarks: ["origin/bookmark2"],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-02T10:00:00Z"),
      committedAt: new Date("2024-01-02T10:00:00Z"),
    },
    {
      commitId: "commit_c",
      changeId: "change_c",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Third change",
      description: "Third change",
      parents: ["commit_b"],
      localBookmarks: ["bookmark1"],
      remoteBookmarks: ["origin/bookmark1"],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-03T10:00:00Z"),
      committedAt: new Date("2024-01-03T10:00:00Z"),
    },
  ] as LogEntry[],

  changeGraph: {
    bookmarks: new Map([
      [
        "bookmark1",
        {
          name: "bookmark1",
          commitId: "commit_c",
          changeId: "change_c",
          hasRemote: true,
          isSynced: true,
        },
      ],
      [
        "bookmark2",
        {
          name: "bookmark2",
          commitId: "commit_b",
          changeId: "change_b",
          hasRemote: true,
          isSynced: true,
        },
      ],
      [
        "bookmark3",
        {
          name: "bookmark3",
          commitId: "commit_a",
          changeId: "change_a",
          hasRemote: false,
          isSynced: false,
        },
      ],
    ]),
    bookmarkToChangeId: new Map([
      ["bookmark1", "change_c"],
      ["bookmark2", "change_b"],
      ["bookmark3", "change_a"],
    ]),
    bookmarkedChangeAdjacencyList: new Map([
      ["change_c", "change_b"],
      ["change_b", "change_a"],
    ]),
    bookmarkedChangeIdToSegment: new Map([
      [
        "change_a",
        [
          {
            commitId: "commit_a",
            changeId: "change_a",
            authorName: "Test User",
            authorEmail: "test@example.com",
            descriptionFirstLine: "First change",
            description: "First change",
            parents: ["commit_trunk"],
            localBookmarks: ["bookmark3"],
            remoteBookmarks: [],
            isCurrentWorkingCopy: false,
            authoredAt: new Date("2024-01-01T10:00:00Z"),
            committedAt: new Date("2024-01-01T10:00:00Z"),
          },
        ],
      ],
      [
        "change_b",
        [
          {
            commitId: "commit_b",
            changeId: "change_b",
            authorName: "Test User",
            authorEmail: "test@example.com",
            descriptionFirstLine: "Second change",
            description: "Second change",
            parents: ["commit_a"],
            localBookmarks: ["bookmark2"],
            remoteBookmarks: ["origin/bookmark2"],
            isCurrentWorkingCopy: false,
            authoredAt: new Date("2024-01-02T10:00:00Z"),
            committedAt: new Date("2024-01-02T10:00:00Z"),
          },
        ],
      ],
      [
        "change_c",
        [
          {
            commitId: "commit_c",
            changeId: "change_c",
            authorName: "Test User",
            authorEmail: "test@example.com",
            descriptionFirstLine: "Third change",
            description: "Third change",
            parents: ["commit_b"],
            localBookmarks: ["bookmark1"],
            remoteBookmarks: ["origin/bookmark1"],
            isCurrentWorkingCopy: false,
            authoredAt: new Date("2024-01-03T10:00:00Z"),
            committedAt: new Date("2024-01-03T10:00:00Z"),
          },
        ],
      ],
    ]),
    stackLeafs: new Set(["change_c"]),
    stackRoots: new Set(["change_a"]),
    stacks: [],
    excludedBookmarkCount: 0,
  } as ChangeGraph,

  existingPRs: new Map([
    [
      "bookmark1",
      {
        number: 123,
        title: "Third change",
        draft: false,
        html_url: "https://github.com/test/repo/pull/123",
        base: { ref: "bookmark2" },
        head: { ref: "bookmark1" },
      } as any,
    ],
    [
      "bookmark2",
      {
        number: 122,
        title: "Second change",
        draft: true,
        html_url: "https://github.com/test/repo/pull/122",
        base: { ref: "bookmark3" },
        head: { ref: "bookmark2" },
      } as any,
    ],
  ]),
};

/**
 * Stack with modified bookmarks (pushed but local changes exist)
 */
export const stackWithModifiedBookmarks = {
  bookmarks: [
    {
      name: "bookmark1",
      commitId: "commit_b",
      changeId: "change_b",
      hasRemote: true,
      isSynced: false, // Modified locally
    },
    {
      name: "bookmark2",
      commitId: "commit_a",
      changeId: "change_a",
      hasRemote: true,
      isSynced: true,
    },
  ] as Bookmark[],

  logEntries: [
    {
      commitId: "commit_a",
      changeId: "change_a",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Base change",
      description: "Base change",
      parents: ["commit_trunk"],
      localBookmarks: ["bookmark2"],
      remoteBookmarks: ["origin/bookmark2"],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-01T10:00:00Z"),
      committedAt: new Date("2024-01-01T10:00:00Z"),
    },
    {
      commitId: "commit_b",
      changeId: "change_b",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Modified change",
      description: "Modified change (local modifications)",
      parents: ["commit_a"],
      localBookmarks: ["bookmark1"],
      remoteBookmarks: ["origin/bookmark1"],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-02T10:00:00Z"),
      committedAt: new Date("2024-01-02T10:00:00Z"),
    },
  ] as LogEntry[],
};

/**
 * Multi-bookmark segment (multiple bookmarks on same change)
 */
export const multiBookmarkSegment: BookmarkSegment = {
  bookmarks: [
    {
      name: "bookmark1",
      commitId: "commit_a",
      changeId: "change_a",
      hasRemote: true,
      isSynced: true,
    },
    {
      name: "bookmark2",
      commitId: "commit_a",
      changeId: "change_a",
      hasRemote: false,
      isSynced: false,
    },
    {
      name: "bookmark3",
      commitId: "commit_a",
      changeId: "change_a",
      hasRemote: false,
      isSynced: false,
    },
  ],
  changes: [
    {
      commitId: "commit_a",
      changeId: "change_a",
      authorName: "Test User",
      authorEmail: "test@example.com",
      descriptionFirstLine: "Change with multiple bookmarks",
      description: "Change with multiple bookmarks",
      parents: ["commit_trunk"],
      localBookmarks: ["bookmark1", "bookmark2", "bookmark3"],
      remoteBookmarks: ["origin/bookmark1"],
      isCurrentWorkingCopy: false,
      authoredAt: new Date("2024-01-01T10:00:00Z"),
      committedAt: new Date("2024-01-01T10:00:00Z"),
    },
  ],
};

/**
 * GitHub remotes for testing remote selection
 */
export const gitHubRemotes = [
  {
    name: "origin",
    url: "https://github.com/testuser/testrepo.git",
  },
  {
    name: "upstream",
    url: "git@github.com:upstream/testrepo.git",
  },
  {
    name: "fork",
    url: "https://company.github.com/company/repo.git", // GitHub subdomain
  },
];

/**
 * Non-GitHub remotes for negative testing
 */
export const nonGitHubRemotes = [
  {
    name: "gitlab",
    url: "https://gitlab.com/user/repo.git",
  },
  {
    name: "bitbucket",
    url: "git@bitbucket.org:user/repo.git",
  },
];
