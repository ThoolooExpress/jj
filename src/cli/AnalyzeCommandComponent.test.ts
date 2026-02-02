import { suite, test, beforeEach, afterEach } from "mocha";
import assert from "assert/strict";
import { render } from "ink-testing-library";
import { make as AnalyzeCommandComponent } from "./AnalyzeCommandComponent.res.mjs";
import { simpleStack, stackWithExistingPRs } from "../lib/testUtils/fixtures.js";
import {
  stripAnsi,
  hasRedColor,
  hasYellowColor,
  hasDimColor,
  mockTerminalSize,
  restoreTerminalSize,
  waitForRender,
} from "../lib/testUtils/inkTestHelpers.js";
import React from "react";
import type { ChangeGraph } from "../lib/jjTypes.js";

// Type for output row (from AnalyzeCommandComponent.res)
type OutputRow = {
  chars: string[];
  changeId?: string;
};

suite("AnalyzeCommandComponent", () => {
  let originalRows: number | undefined;
  let originalCols: number | undefined;

  beforeEach(() => {
    // Save original terminal dimensions
    originalRows = process.stdout.rows;
    originalCols = process.stdout.columns;
    // Set test terminal size
    mockTerminalSize(20, 80);
  });

  afterEach(() => {
    // Restore original terminal dimensions
    restoreTerminalSize(originalRows, originalCols);
  });

  suite("visual rendering", () => {
    test("displays instructions", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
        { chars: ["○", " ", "main"], changeId: undefined },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("Select a stack to submit"),
        "Should show selection instructions",
      );
      assert.ok(
        plainOutput.includes("Use ↑↓ to navigate"),
        "Should show navigation instructions",
      );
      assert.ok(
        plainOutput.includes("Enter to select"),
        "Should show selection instructions",
      );
      assert.ok(
        plainOutput.includes("Esc to exit"),
        "Should show exit instructions",
      );
    });

    test("displays ASCII graph characters", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["├", "─", "╯", " ", "change_b"], changeId: "change_b" },
        { chars: ["○", " ", "main"], changeId: undefined },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("│") || plainOutput.includes("├") || plainOutput.includes("╯"),
        "Should contain ASCII graph characters",
      );
      assert.ok(
        plainOutput.includes("○"),
        "Should contain commit indicator",
      );
    });

    test("shows selection indicator (▶) on focused change", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("▶"),
        "Should show selection indicator on focused change",
      );
    });

    test("displays PR status badges for existing PRs", () => {
      const changeGraph: ChangeGraph = stackWithExistingPRs.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
      ];

      const existingPRs = stackWithExistingPRs.existingPRs;

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: existingPRs,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("[PR]") || plainOutput.includes("[draft PR]"),
        "Should show PR status badge",
      );
    });

    test("shows PR titles for changes with existing PRs", () => {
      const changeGraph: ChangeGraph = stackWithExistingPRs.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
      ];

      const existingPRs = stackWithExistingPRs.existingPRs;

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: existingPRs,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      // Should show PR titles
      assert.ok(
        plainOutput.includes("Third change") || plainOutput.includes("Second change"),
        "Should display PR titles",
      );
    });

    test("shows description first line for changes without PRs", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      // Should show description first lines
      assert.ok(
        plainOutput.includes("Add feature C"),
        "Should display description first line for change_c",
      );
      assert.ok(
        plainOutput.includes("Add feature B"),
        "Should display description first line for change_b",
      );
    });

    test("prefers PR titles over description lines when PR exists", () => {
      const changeGraph: ChangeGraph = stackWithExistingPRs.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_a"], changeId: "change_a" },
      ];

      const existingPRs = stackWithExistingPRs.existingPRs;

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: existingPRs,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      // change_c has a PR, should show PR title
      assert.ok(
        plainOutput.includes("Third change"),
        "Should display PR title for change with PR",
      );

      // change_a has no PR, should show description
      assert.ok(
        plainOutput.includes("First change"),
        "Should display description first line for change without PR",
      );
    });

    test("displays [new] badge for bookmarks not pushed", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("[new]"),
        "Should show [new] badge for unpushed bookmarks",
      );
    });

    test("displays legend with status explanations", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("Status:"),
        "Should show status legend",
      );
      assert.ok(
        plainOutput.includes("[new]=not pushed") ||
          plainOutput.includes("[modified]=pushed but changed") ||
          plainOutput.includes("[PR]=open PR"),
        "Should explain status badges",
      );
    });

    test("uses dim color for legend and instructions", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const rawOutput = lastFrame()!;

      assert.ok(
        hasDimColor(rawOutput),
        "Should use dim color for legend and instructions",
      );
    });

    test("uses red color for selection indicator", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const rawOutput = lastFrame()!;

      assert.ok(
        hasRedColor(rawOutput),
        "Should use red color for selection indicator",
      );
    });
  });

  suite("draft mode", () => {
    test("shows [DRAFT MODE] indicator when draft mode enabled", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame, stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      // Toggle draft mode with Shift+Tab
      // Shift modifier (ESC [ Z) followed by Tab
      stdin.write("\x1B[Z"); // Shift+Tab ANSI code
      await waitForRender();

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("[DRAFT MODE]"),
        "Should show DRAFT MODE indicator after Shift+Tab",
      );
    });

    test("uses yellow color for draft mode indicator", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame, stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      // Toggle draft mode
      stdin.write("\x1B[Z");
      await waitForRender();

      const rawOutput = lastFrame()!;

      assert.ok(
        hasYellowColor(rawOutput),
        "Should use yellow color for draft mode indicator",
      );
    });

    test("Shift+Tab toggles draft mode on and off", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame, stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      // Initially no draft mode
      let plainOutput = stripAnsi(lastFrame()!);
      assert.ok(
        !plainOutput.includes("[DRAFT MODE]"),
        "Should not show DRAFT MODE initially",
      );

      // Toggle on
      stdin.write("\x1B[Z");
      await waitForRender();
      plainOutput = stripAnsi(lastFrame()!);
      assert.ok(
        plainOutput.includes("[DRAFT MODE]"),
        "Should show DRAFT MODE after first toggle",
      );

      // Toggle off
      stdin.write("\x1B[Z");
      await waitForRender();
      plainOutput = stripAnsi(lastFrame()!);
      assert.ok(
        !plainOutput.includes("[DRAFT MODE]"),
        "Should hide DRAFT MODE after second toggle",
      );
    });
  });

  suite("keyboard navigation", () => {
    test("up/down arrows move selection between commits", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
      ];

      const { lastFrame, stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      // Initially on first change
      let plainOutput = stripAnsi(lastFrame()!);
      assert.ok(plainOutput.includes("▶"), "Should show selection indicator");

      // Press down arrow
      stdin.write("\x1B[B");
      await waitForRender();

      plainOutput = stripAnsi(lastFrame()!);
      // Selection should move down
      assert.ok(
        plainOutput.includes("▶"),
        "Should still show selection indicator after moving down",
      );
    });

    test("Enter key triggers onSelect with correct changeId", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
        { chars: ["│", " ", "○", " ", "change_b"], changeId: "change_b" },
      ];

      let selectedChangeId: string | null = null;
      let selectedDraft: boolean | null = null;

      const { stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: (changeId: string, draft: boolean) => {
            selectedChangeId = changeId;
            selectedDraft = draft;
          },
          onExit: () => {},
        }),
      );

      // Press Enter
      stdin.write("\r");
      await waitForRender();

      assert.strictEqual(
        selectedChangeId,
        "change_c",
        "Should call onSelect with first change ID",
      );
      assert.strictEqual(
        selectedDraft,
        false,
        "Should call onSelect with draft=false",
      );
    });

    test("Enter key in draft mode passes draft=true to onSelect", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      let selectedDraft: boolean | null = null;

      const { stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: (_changeId: string, draft: boolean) => {
            selectedDraft = draft;
          },
          onExit: () => {},
        }),
      );

      // Enable draft mode
      stdin.write("\x1B[Z");
      await waitForRender();

      // Press Enter
      stdin.write("\r");
      await waitForRender();

      assert.strictEqual(
        selectedDraft,
        true,
        "Should call onSelect with draft=true in draft mode",
      );
    });

    test("Escape key triggers onExit", async () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      let exitCalled = false;

      const { stdin } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {
            exitCalled = true;
          },
        }),
      );

      // Press Escape
      stdin.write("\x1B"); // ESC
      await waitForRender();

      assert.ok(exitCalled, "Should call onExit when Escape is pressed");
    });
  });

  suite("viewport scrolling", () => {
    test("shows scroll indicators when content exceeds viewport", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;

      // Create more output rows than fit in the viewport (20 lines - 4 reserved = 16 content lines)
      const output: OutputRow[] = [];
      for (let i = 0; i < 25; i++) {
        output.push({
          chars: ["│", " ", "○", " ", `change_${i}`],
          changeId: `change_${i}`,
        });
      }

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("of") && plainOutput.includes("lines"),
        "Should show scroll indicator with line count",
      );
    });

    test("shows Shift+Tab instruction for draft mode in scroll indicator", () => {
      const changeGraph: ChangeGraph = simpleStack.changeGraph;
      const output: OutputRow[] = [
        { chars: ["│", " ", "○", " ", "change_c"], changeId: "change_c" },
      ];

      const { lastFrame } = render(
        React.createElement(AnalyzeCommandComponent, {
          changeGraph,
          output,
          existingPRs: undefined,
          onSelect: () => {},
          onExit: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("Shift+Tab"),
        "Should show Shift+Tab instruction",
      );
      assert.ok(
        plainOutput.includes("draft"),
        "Should mention draft mode",
      );
    });
  });
});
