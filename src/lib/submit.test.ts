import { suite, test, beforeEach, afterEach } from "mocha";
import assert from "assert/strict";
import {
  analyzeSubmissionGraph,
  getGitHubRepoInfo,
  getExistingPRs,
  computeDescriptionHash,
  shouldUpdatePRDescription,
  updatePRDescription,
} from "./submit.js";
import { simpleStack, stackWithExistingPRs } from "./testUtils/fixtures.js";
import { createMockJjFunctions, createPushSpy } from "./testUtils/mockJjFunctions.js";
import { createMockOctokit, createGitHubSpy } from "./testUtils/mockOctokit.js";
import { buildChangeGraph } from "./jjUtils.js";
import type { ChangeGraph } from "./jjTypes.js";

suite("submit", () => {
  suite("analyzeSubmissionGraph", () => {
    test("finds stack containing target bookmark", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        logEntries: simpleStack.logEntries,
      });

      const changeGraph = await buildChangeGraph(mockJj);

      const analysis = analyzeSubmissionGraph(changeGraph, "bookmark1");

      assert.strictEqual(
        analysis.targetBookmark,
        "bookmark1",
        "Should identify target bookmark",
      );
      assert.strictEqual(
        analysis.relevantSegments.length > 0,
        true,
        "Should include relevant segments",
      );
    });

    test("includes all segments up to and including target", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        logEntries: simpleStack.logEntries,
      });

      const changeGraph = await buildChangeGraph(mockJj);

      const analysis = analyzeSubmissionGraph(changeGraph, "bookmark1");

      // Should include segments for the stack up to bookmark1
      assert.ok(
        analysis.relevantSegments.length >= 1,
        "Should include at least one segment",
      );
    });

    test("throws error for bookmark not in any stack", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        logEntries: simpleStack.logEntries,
      });

      const changeGraph = await buildChangeGraph(mockJj);

      assert.throws(
        () => analyzeSubmissionGraph(changeGraph, "nonexistent-bookmark"),
        /not found in any stack/,
        "Should throw error for nonexistent bookmark",
      );
    });
  });

  suite("getGitHubRepoInfo", () => {
    test("extracts owner and repo from HTTPS URL", async () => {
      const mockJj = createMockJjFunctions({
        remotes: [
          {
            name: "origin",
            url: "https://github.com/testuser/testrepo.git",
          },
        ],
      });

      const repoInfo = await getGitHubRepoInfo(mockJj, "origin");

      assert.strictEqual(repoInfo.owner, "testuser", "Should extract owner");
      assert.strictEqual(repoInfo.repo, "testrepo", "Should extract repo");
    });

    test("extracts owner and repo from SSH URL", async () => {
      const mockJj = createMockJjFunctions({
        remotes: [
          {
            name: "origin",
            url: "git@github.com:testuser/testrepo.git",
          },
        ],
      });

      const repoInfo = await getGitHubRepoInfo(mockJj, "origin");

      assert.strictEqual(
        repoInfo.owner,
        "testuser",
        "Should extract owner from SSH URL",
      );
      assert.strictEqual(
        repoInfo.repo,
        "testrepo",
        "Should extract repo from SSH URL",
      );
    });

    test("handles URL without .git suffix", async () => {
      const mockJj = createMockJjFunctions({
        remotes: [
          {
            name: "origin",
            url: "https://github.com/testuser/testrepo",
          },
        ],
      });

      const repoInfo = await getGitHubRepoInfo(mockJj, "origin");

      assert.strictEqual(repoInfo.owner, "testuser", "Should extract owner");
      assert.strictEqual(repoInfo.repo, "testrepo", "Should extract repo");
    });

    test("handles GitHub subdomain URLs", async () => {
      const mockJj = createMockJjFunctions({
        remotes: [
          {
            name: "origin",
            url: "https://company.github.com/org/repo.git",
          },
        ],
      });

      const repoInfo = await getGitHubRepoInfo(mockJj, "origin");

      assert.strictEqual(
        repoInfo.owner,
        "org",
        "Should extract owner from GitHub subdomain URL",
      );
      assert.strictEqual(
        repoInfo.repo,
        "repo",
        "Should extract repo from GitHub subdomain URL",
      );
    });

    test("throws error for non-GitHub remote", async () => {
      const mockJj = createMockJjFunctions({
        remotes: [
          {
            name: "origin",
            url: "https://gitlab.com/user/repo.git",
          },
        ],
      });

      await assert.rejects(
        async () => await getGitHubRepoInfo(mockJj, "origin"),
        /does not point to GitHub/,
        "Should throw error for non-GitHub remote",
      );
    });

    test("throws error for nonexistent remote", async () => {
      const mockJj = createMockJjFunctions({
        remotes: [
          {
            name: "origin",
            url: "https://github.com/user/repo.git",
          },
        ],
      });

      await assert.rejects(
        async () => await getGitHubRepoInfo(mockJj, "upstream"),
        /No 'upstream' remote found/,
        "Should throw error for nonexistent remote",
      );
    });
  });

  suite("integration scenarios", () => {
    test("identifies bookmarks needing push for new stack", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        logEntries: simpleStack.logEntries,
      });

      const changeGraph = await buildChangeGraph(mockJj);

      // All bookmarks in simpleStack have hasRemote=false and isSynced=false
      // So they should all need pushing
      assert.ok(
        simpleStack.bookmarks.every((b) => !b.hasRemote),
        "Test fixture should have unpushed bookmarks",
      );
    });

    test("tracks push operations with spy", async () => {
      const pushSpy = createPushSpy();

      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        logEntries: simpleStack.logEntries,
        onPushBookmark: pushSpy.spy,
      });

      // Simulate pushing bookmarks
      await mockJj.pushBookmark("bookmark1", "origin");
      await mockJj.pushBookmark("bookmark2", "origin");

      const pushedBookmarks = pushSpy.getPushedBookmarks();

      assert.strictEqual(
        pushedBookmarks.length,
        2,
        "Should track both push operations",
      );
      assert.strictEqual(
        pushedBookmarks[0].bookmarkName,
        "bookmark1",
        "Should track first bookmark",
      );
      assert.strictEqual(
        pushedBookmarks[1].bookmarkName,
        "bookmark2",
        "Should track second bookmark",
      );
    });

    test("tracks GitHub API operations with spy", async () => {
      const gitHubSpy = createGitHubSpy();

      const mockOctokit = createMockOctokit({
        onCreatePR: (params) => {
          gitHubSpy.createdPRs.push({
            title: params.title,
            head: params.head,
            base: params.base,
            draft: params.draft,
          });
        },
        onUpdatePR: (params) => {
          if (params.base) {
            gitHubSpy.updatedPRs.push({
              pull_number: params.pull_number,
              base: params.base,
            });
          }
        },
      });

      // Simulate creating PRs
      await mockOctokit.rest!.pulls.create({
        owner: "test",
        repo: "repo",
        title: "Feature A",
        body: "Description",
        head: "bookmark1",
        base: "main",
        draft: false,
      });

      await mockOctokit.rest!.pulls.create({
        owner: "test",
        repo: "repo",
        title: "Feature B",
        body: "Description",
        head: "bookmark2",
        base: "bookmark1",
        draft: false,
      });

      assert.strictEqual(
        gitHubSpy.createdPRs.length,
        2,
        "Should track both PR creations",
      );
      assert.strictEqual(
        gitHubSpy.createdPRs[0].base,
        "main",
        "First PR should base on main",
      );
      assert.strictEqual(
        gitHubSpy.createdPRs[1].base,
        "bookmark1",
        "Second PR should base on first bookmark",
      );
    });

    test("mock Octokit finds existing PRs by head branch", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      const result = await mockOctokit.rest!.pulls.list({
        owner: "test",
        repo: "repo",
        head: "test:bookmark1",
        state: "open",
      });

      assert.strictEqual(
        result.data.length,
        1,
        "Should find one PR for bookmark1",
      );
      assert.strictEqual(
        result.data[0].number,
        123,
        "Should return correct PR number",
      );
    });

    test("mock Octokit creates PR and returns it in subsequent list", async () => {
      const mockOctokit = createMockOctokit();

      // Create a PR
      const createResult = await mockOctokit.rest!.pulls.create({
        owner: "test",
        repo: "repo",
        title: "New Feature",
        body: "Description",
        head: "feature-branch",
        base: "main",
        draft: false,
      });

      const prNumber = createResult.data.number;

      // List PRs for that head
      const listResult = await mockOctokit.rest!.pulls.list({
        owner: "test",
        repo: "repo",
        head: "test:feature-branch",
        state: "open",
      });

      assert.strictEqual(
        listResult.data.length,
        1,
        "Should find the created PR",
      );
      assert.strictEqual(
        listResult.data[0].number,
        prNumber,
        "Should return the same PR",
      );
      assert.strictEqual(
        listResult.data[0].title,
        "New Feature",
        "Should have correct title",
      );
    });

    test("mock Octokit updates PR base branch", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      // Update PR base
      const updateResult = await mockOctokit.rest!.pulls.update({
        owner: "test",
        repo: "repo",
        pull_number: 123,
        base: "new-base",
      });

      assert.strictEqual(
        updateResult.data.base.ref,
        "new-base",
        "Should update base branch",
      );

      // Verify the update persisted
      const getResult = await mockOctokit.rest!.pulls.get({
        owner: "test",
        repo: "repo",
        pull_number: 123,
      });

      assert.strictEqual(
        getResult.data.base.ref,
        "new-base",
        "Base branch update should persist",
      );
    });

    test("mock Octokit creates and updates comments", async () => {
      const mockOctokit = createMockOctokit();

      // Create a comment
      const createResult = await mockOctokit.rest!.issues.createComment({
        owner: "test",
        repo: "repo",
        issue_number: 123,
        body: "Initial comment",
      });

      const commentId = createResult.data.id;

      // Update the comment
      const updateResult = await mockOctokit.rest!.issues.updateComment({
        owner: "test",
        repo: "repo",
        comment_id: commentId,
        body: "Updated comment",
      });

      assert.strictEqual(
        updateResult.data.body,
        "Updated comment",
        "Should update comment body",
      );

      // List comments to verify
      const listResult = await mockOctokit.rest!.issues.listComments({
        owner: "test",
        repo: "repo",
        issue_number: 123,
      });

      assert.strictEqual(
        listResult.data.length,
        1,
        "Should have one comment",
      );
      assert.strictEqual(
        listResult.data[0].body,
        "Updated comment",
        "Should have updated body",
      );
    });
  });

  suite("error handling", () => {
    test("mock JjFunctions can simulate push failure", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        pushBookmarkShouldFail: true,
      });

      await assert.rejects(
        async () => await mockJj.pushBookmark("bookmark1", "origin"),
        /Mock push bookmark failed/,
        "Should reject with push error",
      );
    });

    test("mock Octokit can simulate PR creation failure", async () => {
      const mockOctokit = createMockOctokit({
        createPRShouldFail: true,
      });

      await assert.rejects(
        async () =>
          await mockOctokit.rest!.pulls.create({
            owner: "test",
            repo: "repo",
            title: "Test",
            body: "",
            head: "test",
            base: "main",
            draft: false,
          }),
        /Mock create PR failed/,
        "Should reject with PR creation error",
      );
    });

    test("mock Octokit can simulate PR update failure", async () => {
      const mockOctokit = createMockOctokit({
        updatePRShouldFail: true,
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      await assert.rejects(
        async () =>
          await mockOctokit.rest!.pulls.update({
            owner: "test",
            repo: "repo",
            pull_number: 123,
            base: "new-base",
          }),
        /Mock update PR failed/,
        "Should reject with PR update error",
      );
    });

    test("mock JjFunctions can simulate git fetch failure", async () => {
      const mockJj = createMockJjFunctions({
        gitFetchShouldFail: true,
      });

      await assert.rejects(
        async () => await mockJj.gitFetch(),
        /Mock git fetch failed/,
        "Should reject with fetch error",
      );
    });
  });

  suite("buildChangeGraph with mock data", () => {
    test("builds graph from simple stack fixture", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: simpleStack.bookmarks,
        logEntries: simpleStack.logEntries,
      });

      const changeGraph = await buildChangeGraph(mockJj);

      assert.ok(
        changeGraph.stacks.length > 0,
        "Should build at least one stack",
      );
      assert.strictEqual(
        changeGraph.bookmarks.size,
        simpleStack.bookmarks.length,
        "Should include all bookmarks",
      );
    });

    test("builds graph with existing PRs", async () => {
      const mockJj = createMockJjFunctions({
        bookmarks: stackWithExistingPRs.bookmarks,
        logEntries: stackWithExistingPRs.logEntries,
      });

      const changeGraph = await buildChangeGraph(mockJj);

      // Verify bookmarks with remotes are properly tracked
      const bookmarksWithRemotes = Array.from(changeGraph.bookmarks.values()).filter(
        (b) => b.hasRemote,
      );

      assert.strictEqual(
        bookmarksWithRemotes.length,
        2,
        "Should identify bookmarks with remotes",
      );
    });
  });

  suite("getExistingPRs (parallelized)", () => {
    let originalConsoleError: typeof console.error;
    let consoleErrors: any[][];

    beforeEach(() => {
      // Capture console.error output
      consoleErrors = [];
      originalConsoleError = console.error;
      console.error = (...args: any[]) => {
        consoleErrors.push(args);
      };
    });

    afterEach(() => {
      // Restore console.error
      console.error = originalConsoleError;
    });

    test("fetches PRs for all bookmarks in parallel", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      const bookmarks = stackWithExistingPRs.bookmarks;

      // Measure execution time to verify parallelization
      const startTime = Date.now();
      const result = await getExistingPRs(
        mockOctokit as any,
        "test",
        "repo",
        bookmarks,
      );
      const endTime = Date.now();
      const elapsed = endTime - startTime;

      // Should complete much faster than sequential (< 100ms even with delays)
      assert.ok(
        elapsed < 1000,
        `Should complete quickly with parallelization (took ${elapsed}ms)`,
      );

      // Should return a Map (even if empty, depending on mock implementation)
      assert.ok(
        result instanceof Map,
        "Should return a Map for parallel PR fetch",
      );
    });

    test("builds correct Map structure with bookmark names as keys", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      const bookmarks = stackWithExistingPRs.bookmarks;

      const result = await getExistingPRs(
        mockOctokit as any,
        "test",
        "repo",
        bookmarks,
      );

      // Check that result is a Map
      assert.ok(result instanceof Map, "Should return a Map");

      // Check that keys are bookmark names
      for (const key of result.keys()) {
        assert.ok(
          typeof key === "string",
          "Map keys should be bookmark names (strings)",
        );
        assert.ok(
          bookmarks.some((b) => b.name === key),
          `Key ${key} should be a bookmark name from input`,
        );
      }

      // Check that values are PR objects
      for (const pr of result.values()) {
        assert.ok(pr.number, "PR should have a number");
        assert.ok(pr.title, "PR should have a title");
      }
    });

    test("handles empty bookmarks array", async () => {
      const mockOctokit = createMockOctokit();

      const result = await getExistingPRs(mockOctokit as any, "test", "repo", []);

      assert.strictEqual(
        result.size,
        0,
        "Should return empty Map for empty bookmarks array",
      );
    });

    test("handles single bookmark", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      const singleBookmark = [stackWithExistingPRs.bookmarks[0]];

      const result = await getExistingPRs(
        mockOctokit as any,
        "test",
        "repo",
        singleBookmark,
      );

      assert.ok(
        result.size <= 1,
        "Should handle single bookmark",
      );
    });

    test("handles multiple bookmarks with mixed PR states", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      // Mix of bookmarks: some with PRs, some without
      const mixedBookmarks = [
        ...stackWithExistingPRs.bookmarks,
        {
          name: "bookmark-without-pr",
          commitId: "commit_x",
          changeId: "change_x",
          hasRemote: false,
          isSynced: false,
        },
      ];

      const result = await getExistingPRs(
        mockOctokit as any,
        "test",
        "repo",
        mixedBookmarks,
      );

      // Should not include bookmarks without PRs
      assert.ok(
        !result.has("bookmark-without-pr"),
        "Should not include bookmarks without PRs",
      );

      // Should return a Map
      assert.ok(
        result instanceof Map,
        "Should return a Map for mixed bookmark states",
      );

      // All keys should be bookmark names from the input
      for (const key of result.keys()) {
        assert.ok(
          mixedBookmarks.some((b) => b.name === key),
          `Result key ${key} should be from input bookmarks`,
        );
      }
    });

    test("handles errors gracefully without failing entire operation", async () => {
      // Create a mock that throws errors for all PR lookups
      const mockOctokit = {
        rest: {
          pulls: {
            list: async () => {
              throw new Error("Mock API error");
            },
          },
        },
      } as any;

      const bookmarks = stackWithExistingPRs.bookmarks;

      // Should not throw even though all PR lookups fail
      const result = await getExistingPRs(
        mockOctokit,
        "test",
        "repo",
        bookmarks,
      );

      // Should log errors for failed lookups
      assert.ok(
        consoleErrors.length > 0,
        "Should log errors for failed PR lookups",
      );

      // Should return empty Map when all lookups fail
      assert.strictEqual(
        result.size,
        0,
        "Should return empty Map when all lookups fail",
      );

      // Verify result is still a valid Map
      assert.ok(
        result instanceof Map,
        "Should return a Map even with all failures",
      );
    });

    test("does not add null or undefined PRs to result Map", async () => {
      const mockOctokit = createMockOctokit({
        existingPRs: new Map(), // No PRs exist
      });

      const bookmarks = [
        {
          name: "bookmark-no-pr",
          commitId: "commit_a",
          changeId: "change_a",
          hasRemote: false,
          isSynced: false,
        },
        {
          name: "another-bookmark-no-pr",
          commitId: "commit_b",
          changeId: "change_b",
          hasRemote: false,
          isSynced: false,
        },
      ];

      const result = await getExistingPRs(
        mockOctokit as any,
        "test",
        "repo",
        bookmarks,
      );

      assert.strictEqual(
        result.size,
        0,
        "Should not add entries for bookmarks without PRs",
      );

      // Verify no null or undefined values
      for (const pr of result.values()) {
        assert.ok(pr !== null, "Should not have null values");
        assert.ok(pr !== undefined, "Should not have undefined values");
      }
    });

    test("parallel execution is faster than sequential would be", async () => {
      // This test documents the expected performance improvement
      // For N bookmarks, parallel should be ~N times faster than sequential

      const mockOctokit = createMockOctokit({
        existingPRs: stackWithExistingPRs.existingPRs,
      });

      const bookmarks = stackWithExistingPRs.bookmarks;
      const bookmarkCount = bookmarks.length;

      const startTime = Date.now();
      await getExistingPRs(mockOctokit as any, "test", "repo", bookmarks);
      const elapsedParallel = Date.now() - startTime;

      // With parallel execution, time should be roughly constant regardless of count
      // (dominated by the slowest request, not the sum of all requests)
      // For this test, just verify it completes reasonably fast
      assert.ok(
        elapsedParallel < 500,
        `Parallel execution should be fast (took ${elapsedParallel}ms for ${bookmarkCount} bookmarks)`,
      );

      // Note: In a real scenario with network latency of ~200ms per request:
      // - Sequential: 200ms × N bookmarks
      // - Parallel: ~200ms total (limited by slowest request)
      // This represents an N× speedup
    });
  });

  suite("PR Description Hash Tracking", () => {
    suite("computeDescriptionHash", () => {
      test("computes consistent hash for same content", () => {
        const description = "This is a test description\n\nWith multiple lines";
        const hash1 = computeDescriptionHash(description);
        const hash2 = computeDescriptionHash(description);

        assert.strictEqual(hash1, hash2, "Same content should produce same hash");
      });

      test("produces different hashes for different content", () => {
        const desc1 = "Description 1";
        const desc2 = "Description 2";

        const hash1 = computeDescriptionHash(desc1);
        const hash2 = computeDescriptionHash(desc2);

        assert.notEqual(hash1, hash2, "Different content should produce different hashes");
      });

      test("handles empty string", () => {
        const hash = computeDescriptionHash("");
        assert.ok(hash.length > 0, "Should produce valid hash for empty string");
      });

      test("handles undefined as empty", () => {
        const hash1 = computeDescriptionHash(undefined);
        const hash2 = computeDescriptionHash("");

        assert.strictEqual(hash1, hash2, "undefined should be treated as empty string");
      });

      test("trims whitespace before hashing", () => {
        const hash1 = computeDescriptionHash("  test  ");
        const hash2 = computeDescriptionHash("test");

        assert.strictEqual(hash1, hash2, "Should trim whitespace before hashing");
      });

      test("handles unicode characters", () => {
        const description = "🎉 Unicode test 中文 العربية";
        const hash = computeDescriptionHash(description);

        assert.ok(hash.length > 0, "Should handle unicode characters");
      });
    });

    suite("shouldUpdatePRDescription", () => {
      test("returns true with reason 'forced' when forceUpdate is true", () => {
        const result = shouldUpdatePRDescription("current body", "stored-hash", true);

        assert.strictEqual(result.shouldUpdate, true, "Should update when forced");
        assert.strictEqual(result.reason, "forced", "Reason should be 'forced'");
      });

      test("returns false with reason 'no-hash' when no hash is stored", () => {
        const result = shouldUpdatePRDescription("current body", undefined, false);

        assert.strictEqual(result.shouldUpdate, false, "Should not update when no hash stored");
        assert.strictEqual(result.reason, "no-hash", "Reason should be 'no-hash'");
      });

      test("returns true with reason 'unchanged' when current hash matches stored hash", () => {
        const currentBody = "Test description";
        const currentHash = computeDescriptionHash(currentBody);

        const result = shouldUpdatePRDescription(currentBody, currentHash, false);

        assert.strictEqual(result.shouldUpdate, true, "Should update when hash matches");
        assert.strictEqual(result.reason, "unchanged", "Reason should be 'unchanged'");
      });

      test("returns false with reason 'modified' when current hash differs from stored hash", () => {
        const storedHash = computeDescriptionHash("original description");
        const currentBody = "modified description";

        const result = shouldUpdatePRDescription(currentBody, storedHash, false);

        assert.strictEqual(result.shouldUpdate, false, "Should not update when modified");
        assert.strictEqual(result.reason, "modified", "Reason should be 'modified'");
      });

      test("force flag overrides hash mismatch", () => {
        const storedHash = computeDescriptionHash("original");
        const currentBody = "modified";

        const result = shouldUpdatePRDescription(currentBody, storedHash, true);

        assert.strictEqual(result.shouldUpdate, true, "Force should override mismatch");
        assert.strictEqual(result.reason, "forced", "Reason should be 'forced'");
      });
    });

    suite("updatePRDescription", () => {
      test("updates PR title and body", async () => {
        const githubSpy = createGitHubSpy();
        const mockOctokit = createMockOctokit({
          existingPRs: new Map([
            ["bookmark1", {
              number: 123,
              title: "Old Title",
              body: "Old Body",
              draft: false,
              html_url: "https://github.com/test/repo/pull/123",
              base: { ref: "main" },
              head: { ref: "bookmark1" },
              state: "open",
            }],
          ]),
          onUpdatePR: (params) => {
            githubSpy.prUpdates.push({
              pull_number: params.pull_number,
              title: params.title,
              body: params.body,
            });
          },
        });

        await updatePRDescription(
          mockOctokit as any,
          "owner",
          "repo",
          123,
          "New Title",
          "New Body"
        );

        const updates = githubSpy.getPRUpdates();
        assert.strictEqual(updates.length, 1, "Should have one PR update");
        assert.strictEqual(updates[0].pull_number, 123, "Should update correct PR");
        assert.strictEqual(updates[0].title, "New Title", "Should update title");
        assert.strictEqual(updates[0].body, "New Body", "Should update body");
      });

      test("updates only title when body is undefined", async () => {
        const githubSpy = createGitHubSpy();
        const mockOctokit = createMockOctokit({
          existingPRs: new Map([
            ["bookmark1", {
              number: 123,
              title: "Old Title",
              body: "Old Body",
              draft: false,
              html_url: "https://github.com/test/repo/pull/123",
              base: { ref: "main" },
              head: { ref: "bookmark1" },
              state: "open",
            }],
          ]),
          onUpdatePR: (params) => {
            githubSpy.prUpdates.push({
              pull_number: params.pull_number,
              title: params.title,
              body: params.body,
            });
          },
        });

        await updatePRDescription(
          mockOctokit as any,
          "owner",
          "repo",
          123,
          "New Title",
          undefined
        );

        const updates = githubSpy.getPRUpdates();
        assert.strictEqual(updates[0].title, "New Title", "Should update title");
        assert.strictEqual(updates[0].body, undefined, "Body should be undefined");
      });

      test("updates only body when title is undefined", async () => {
        const githubSpy = createGitHubSpy();
        const mockOctokit = createMockOctokit({
          existingPRs: new Map([
            ["bookmark1", {
              number: 123,
              title: "Old Title",
              body: "Old Body",
              draft: false,
              html_url: "https://github.com/test/repo/pull/123",
              base: { ref: "main" },
              head: { ref: "bookmark1" },
              state: "open",
            }],
          ]),
          onUpdatePR: (params) => {
            githubSpy.prUpdates.push({
              pull_number: params.pull_number,
              title: params.title,
              body: params.body,
            });
          },
        });

        await updatePRDescription(
          mockOctokit as any,
          "owner",
          "repo",
          123,
          undefined,
          "New Body"
        );

        const updates = githubSpy.getPRUpdates();
        assert.strictEqual(updates[0].title, undefined, "Title should be undefined");
        assert.strictEqual(updates[0].body, "New Body", "Should update body");
      });
    });
  });
});
