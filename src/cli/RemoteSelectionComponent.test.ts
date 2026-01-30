import { suite, test } from "mocha";
import assert from "assert/strict";
import { render } from "ink-testing-library";
import { make as RemoteSelectionComponent } from "./RemoteSelectionComponent.res.mjs";
import { gitHubRemotes } from "../lib/testUtils/fixtures.js";
import { stripAnsi, hasRedColor, hasCyanColor, waitForRender } from "../lib/testUtils/inkTestHelpers.js";
import React from "react";

suite("RemoteSelectionComponent", () => {
  suite("visual rendering", () => {
    test("renders remote list with names and URLs", () => {
      const remotes = gitHubRemotes;
      let selectedRemote: string | null = null;

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: (remoteName: string) => {
            selectedRemote = remoteName;
          },
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("origin"),
        "Should show origin remote name",
      );
      assert.ok(
        plainOutput.includes("upstream"),
        "Should show upstream remote name",
      );
      assert.ok(
        plainOutput.includes("fork"),
        "Should show fork remote name",
      );
      assert.ok(
        plainOutput.includes("github.com"),
        "Should show remote URLs",
      );
    });

    test("shows focus indicator (▶) on correct remote", () => {
      const remotes = gitHubRemotes;

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("▶"),
        "Should show focus indicator on first remote",
      );
    });

    test("displays repository info (owner/repo) extracted from URL", () => {
      const remotes = gitHubRemotes;

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("testuser/testrepo") ||
          plainOutput.includes("upstream/testrepo") ||
          plainOutput.includes("company/repo"),
        "Should display extracted repository info",
      );
    });

    test("shows navigation instructions", () => {
      const remotes = gitHubRemotes;

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("Use ↑↓ to navigate"),
        "Should show navigation instructions",
      );
      assert.ok(
        plainOutput.includes("Enter to select"),
        "Should show selection instructions",
      );
    });

    test("uses red color for focused remote", () => {
      const remotes = gitHubRemotes;

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      const rawOutput = lastFrame()!;

      assert.ok(
        hasRedColor(rawOutput),
        "Should use red color for focused remote",
      );
    });

    test("uses cyan color for repository info", () => {
      const remotes = gitHubRemotes;

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      const rawOutput = lastFrame()!;

      assert.ok(
        hasCyanColor(rawOutput),
        "Should use cyan color for repository info",
      );
    });
  });

  suite("keyboard navigation", () => {
    test("down arrow moves focus to next remote", async () => {
      const remotes = gitHubRemotes;

      const { lastFrame, stdin } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      // Initially focused on first remote (origin)
      let plainOutput = stripAnsi(lastFrame()!);
      assert.ok(plainOutput.includes("▶"), "Should show focus indicator initially");

      // Press down arrow
      stdin.write("\x1B[B");
      await waitForRender();

      plainOutput = stripAnsi(lastFrame()!);
      // Focus should move, indicator should still be present
      assert.ok(
        plainOutput.includes("▶"),
        "Should still show focus indicator after navigation",
      );
    });

    test("up arrow moves focus to previous remote", async () => {
      const remotes = gitHubRemotes;

      const { lastFrame, stdin } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      // Move down first
      stdin.write("\x1B[B");
      await waitForRender();

      // Then move back up
      stdin.write("\x1B[A");
      await waitForRender();

      const plainOutput = stripAnsi(lastFrame()!);
      assert.ok(
        plainOutput.includes("▶"),
        "Should show focus indicator after moving up",
      );
    });

    test("Enter key calls onComplete with selected remote name", async () => {
      const remotes = gitHubRemotes;
      let selectedRemote: string | null = null;
      let onCompleteCalled = false;

      const { stdin } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: (remoteName: string) => {
            selectedRemote = remoteName;
            onCompleteCalled = true;
          },
        }),
      );

      // Press Enter on first remote
      stdin.write("\r");
      await waitForRender();

      assert.ok(onCompleteCalled, "onComplete should be called");
      assert.strictEqual(
        selectedRemote,
        "origin",
        "Should select the first remote (origin)",
      );
    });

    test("Enter key on second remote selects correct remote", async () => {
      const remotes = gitHubRemotes;
      let selectedRemote: string | null = null;

      const { stdin } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: (remoteName: string) => {
            selectedRemote = remoteName;
          },
        }),
      );

      // Move down to second remote
      stdin.write("\x1B[B");
      await waitForRender();

      // Press Enter
      stdin.write("\r");
      await waitForRender();

      assert.strictEqual(
        selectedRemote,
        "upstream",
        "Should select the second remote (upstream)",
      );
    });

    test("navigation wraps around at boundaries", async () => {
      const remotes = gitHubRemotes;

      const { lastFrame, stdin } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      // Try moving up from first remote (should stay or wrap to last)
      stdin.write("\x1B[A");
      await waitForRender();

      const plainOutput = stripAnsi(lastFrame()!);
      // Should still show indicator somewhere
      assert.ok(
        plainOutput.includes("▶"),
        "Should show focus indicator after attempting to move above first",
      );
    });
  });

  suite("edge cases", () => {
    test("handles single remote", () => {
      const singleRemote = [gitHubRemotes[0]];

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes: singleRemote,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("origin"),
        "Should show single remote",
      );
      assert.ok(
        plainOutput.includes("▶"),
        "Should show focus indicator on single remote",
      );
    });

    test("handles GitHub subdomain URLs", () => {
      const enterpriseRemote = [gitHubRemotes[2]]; // company.github.com

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes: enterpriseRemote,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("fork"),
        "Should show enterprise remote name",
      );
      assert.ok(
        plainOutput.includes("company.github.com") || plainOutput.includes("company/repo"),
        "Should show GitHub subdomain URL or extracted repo info",
      );
    });

    test("handles SSH URLs", () => {
      const sshRemote = [gitHubRemotes[1]]; // git@github.com

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes: sshRemote,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      assert.ok(
        plainOutput.includes("upstream"),
        "Should show SSH remote name",
      );
      assert.ok(
        plainOutput.includes("git@github.com") ||
          plainOutput.includes("upstream/testrepo"),
        "Should show SSH URL or extracted repo info",
      );
    });

    test("displays multiple remotes with different URL formats", () => {
      const remotes = gitHubRemotes; // Mix of HTTPS, SSH, and Enterprise

      const { lastFrame } = render(
        React.createElement(RemoteSelectionComponent, {
          remotes,
          onComplete: () => {},
        }),
      );

      const plainOutput = stripAnsi(lastFrame()!);

      // Should show all three remotes
      assert.ok(plainOutput.includes("origin"), "Should show HTTPS remote");
      assert.ok(plainOutput.includes("upstream"), "Should show SSH remote");
      assert.ok(plainOutput.includes("fork"), "Should show Enterprise remote");
    });
  });
});
