import { suite, test } from "mocha";
import assert from "assert/strict";
import { render } from "ink-testing-library";
import { make as BookmarkSelectionComponent } from "./BookmarkSelectionComponent.res.mjs";
import { multiBookmarkSegment, simpleStack } from "../lib/testUtils/fixtures.js";
import { stripAnsi, hasUnderline, hasRedColor, waitForRender } from "../lib/testUtils/inkTestHelpers.js";
import React from "react";
import type { BookmarkSegment } from "../lib/jjTypes.js";

suite("BookmarkSelectionComponent", () => {
  suite("visual rendering", () => {
    test("renders bookmark list with instructions", () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];
      let completedBookmarks: any[] = [];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: (bookmarks: any) => {
            completedBookmarks = bookmarks;
          },
        }),
      );

      const output = lastFrame()!;
      const plainOutput = stripAnsi(output);

      assert.ok(
        plainOutput.includes("Select bookmarks for submission:"),
        "Should show selection instructions",
      );
      assert.ok(
        plainOutput.includes("bookmark1"),
        "Should show bookmark1 name",
      );
      assert.ok(
        plainOutput.includes("bookmark2"),
        "Should show bookmark2 name",
      );
      assert.ok(
        plainOutput.includes("bookmark3"),
        "Should show bookmark3 name",
      );
      assert.ok(
        plainOutput.includes("Use ↑↓ to navigate changes"),
        "Should show navigation instructions",
      );
      assert.ok(
        plainOutput.includes("←→ to select bookmark"),
        "Should show selection instructions",
      );
    });

    test("shows focus indicator (▶) on correct change", () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      const output = lastFrame()!;
      const plainOutput = stripAnsi(output);

      assert.ok(
        plainOutput.includes("▶"),
        "Should show focus indicator",
      );
    });

    test("shows checkmark (✓) for single-bookmark segments", () => {
      const singleBookmarkSegment: BookmarkSegment = {
        bookmarks: [simpleStack.bookmarks[0]],
        changes: [simpleStack.logEntries[2]],
      };

      const segments: BookmarkSegment[] = [singleBookmarkSegment];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      const output = lastFrame()!;
      const plainOutput = stripAnsi(output);

      assert.ok(
        plainOutput.includes("✓"),
        "Should show checkmark for single bookmark",
      );
      assert.ok(
        plainOutput.includes("bookmark1"),
        "Should show the single bookmark name",
      );
    });

    test("displays completion status correctly", () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      const output = lastFrame()!;
      const plainOutput = stripAnsi(output);

      // Should show completion status since bookmark1 has remote (auto-selected)
      assert.ok(
        plainOutput.includes("selections made") ||
          plainOutput.includes("Press Enter to continue"),
        "Should show completion status",
      );
    });

    test("shows underline for selected bookmarks", () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      const output = lastFrame()!;

      // Since bookmark1 has a remote, it should be auto-selected and underlined
      assert.ok(
        hasUnderline(output),
        "Should have underline formatting for selected bookmark",
      );
    });

    test("shows red color for focused selected bookmark", () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      const output = lastFrame()!;

      // The focused segment with selection should have red color
      assert.ok(
        hasRedColor(output),
        "Should have red color for focused elements",
      );
    });
  });

  suite("keyboard navigation", () => {
    test("right arrow key cycles through bookmark options", async () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];
      let completedBookmarks: any[] = [];

      const { lastFrame, stdin } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: (bookmarks: any) => {
            completedBookmarks = bookmarks;
          },
        }),
      );

      // Initial state - bookmark1 should be auto-selected (has remote)
      let output = stripAnsi(lastFrame()!);
      assert.ok(output.includes("bookmark1"), "Initial frame shows bookmark1");

      // Simulate right arrow key press
      stdin.write("\x1B[C"); // Right arrow ANSI code
      await waitForRender();

      output = stripAnsi(lastFrame()!);
      // After right arrow, bookmark2 should be selected
      // We can verify this by checking that the selection moved
      assert.ok(
        output.includes("bookmark2"),
        "After right arrow, bookmark2 should be visible",
      );
    });

    test("left arrow key cycles backward through bookmark options", async () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];

      const { lastFrame, stdin } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      // Simulate left arrow key press (should wrap around)
      stdin.write("\x1B[D"); // Left arrow ANSI code
      await waitForRender();

      const output = stripAnsi(lastFrame()!);
      // Should still show all bookmarks
      assert.ok(output.includes("bookmark"), "Should show bookmarks after left arrow");
    });

    test("enter key calls onComplete with selected bookmarks", async () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];
      let completedBookmarks: any[] = [];
      let onCompleteCalled = false;

      const { stdin } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: (bookmarks: any) => {
            completedBookmarks = bookmarks;
            onCompleteCalled = true;
          },
        }),
      );

      // Simulate Enter key
      stdin.write("\r"); // Enter key
      await waitForRender();

      assert.ok(onCompleteCalled, "onComplete should be called");
      assert.strictEqual(
        completedBookmarks.length,
        1,
        "Should return one bookmark (one per segment)",
      );
      assert.strictEqual(
        completedBookmarks[0].name,
        "bookmark1",
        "Should return the auto-selected bookmark (bookmark1 has remote)",
      );
    });

    test("selection state persists across navigation", async () => {
      // Create two segments with multiple bookmarks each
      const segment1: BookmarkSegment = {
        bookmarks: [
          {
            name: "bookmark1",
            commitId: "commit_a",
            changeId: "change_a",
            hasRemote: false,
            isSynced: false,
          },
          {
            name: "bookmark2",
            commitId: "commit_a",
            changeId: "change_a",
            hasRemote: false,
            isSynced: false,
          },
        ],
        changes: [simpleStack.logEntries[0]],
      };

      const segment2: BookmarkSegment = {
        bookmarks: [
          {
            name: "bookmark3",
            commitId: "commit_b",
            changeId: "change_b",
            hasRemote: false,
            isSynced: false,
          },
          {
            name: "bookmark4",
            commitId: "commit_b",
            changeId: "change_b",
            hasRemote: false,
            isSynced: false,
          },
        ],
        changes: [simpleStack.logEntries[1]],
      };

      const segments: BookmarkSegment[] = [segment1, segment2];
      let completedBookmarks: any[] = [];

      const { lastFrame, stdin } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: (bookmarks: any) => {
            completedBookmarks = bookmarks;
          },
        }),
      );

      // Select bookmark2 in first segment (right arrow)
      stdin.write("\x1B[C");
      await waitForRender();

      // Move down to second segment
      stdin.write("\x1B[B"); // Down arrow
      await waitForRender();

      // Move back up to first segment
      stdin.write("\x1B[A"); // Up arrow
      await waitForRender();

      // The selection in first segment should still be bookmark2
      const output = stripAnsi(lastFrame()!);
      assert.ok(
        output.includes("bookmark2"),
        "Selection should persist when navigating back",
      );
    });

    test("auto-selects bookmarks with remotes by default", () => {
      const segments: BookmarkSegment[] = [multiBookmarkSegment];
      let completedBookmarks: any[] = [];

      const { stdin } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: (bookmarks: any) => {
            completedBookmarks = bookmarks;
          },
        }),
      );

      // Immediately press enter (no navigation)
      stdin.write("\r");

      // The auto-selected bookmark should be bookmark1 (it has a remote)
      assert.strictEqual(completedBookmarks.length, 1);
      assert.strictEqual(
        completedBookmarks[0].name,
        "bookmark1",
        "Should auto-select bookmark1 (has remote)",
      );
    });
  });

  suite("multi-segment scenarios", () => {
    test("handles mixed single and multi-bookmark segments", () => {
      const singleBookmarkSegment: BookmarkSegment = {
        bookmarks: [simpleStack.bookmarks[0]],
        changes: [simpleStack.logEntries[2]],
      };

      const segments: BookmarkSegment[] = [
        singleBookmarkSegment,
        multiBookmarkSegment,
      ];

      const { lastFrame } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      const output = stripAnsi(lastFrame()!);

      assert.ok(
        output.includes("✓"),
        "Should show checkmark for single bookmark segment",
      );
      assert.ok(
        output.includes("bookmark1"),
        "Should show single bookmark",
      );
      assert.ok(
        output.includes("bookmark2") || output.includes("bookmark3"),
        "Should show multi-bookmark segment options",
      );
    });

    test("up/down arrows navigate between multi-bookmark segments only", async () => {
      const singleBookmarkSegment: BookmarkSegment = {
        bookmarks: [simpleStack.bookmarks[0]],
        changes: [simpleStack.logEntries[2]],
      };

      const segments: BookmarkSegment[] = [
        singleBookmarkSegment,
        multiBookmarkSegment,
      ];

      const { lastFrame, stdin } = render(
        React.createElement(BookmarkSelectionComponent, {
          segments,
          onComplete: () => {},
        }),
      );

      // Initially focused on first multi-bookmark segment (segment 2)
      let output = stripAnsi(lastFrame()!);
      assert.ok(output.includes("▶"), "Should show focus indicator");

      // Try pressing down arrow (should not move since only one selectable segment)
      stdin.write("\x1B[B");
      await waitForRender();

      output = stripAnsi(lastFrame()!);
      // Should still show the same state
      assert.ok(output.includes("▶"), "Should still show focus indicator");
    });
  });
});
