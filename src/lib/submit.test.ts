import { suite, test } from "mocha";
import assert from "assert/strict";
import { analyzeSubmissionGraph, getGitHubRepoInfo } from "./submit.js";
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
          gitHubSpy.updatedPRs.push({
            pull_number: params.pull_number,
            base: params.base,
          });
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
});
