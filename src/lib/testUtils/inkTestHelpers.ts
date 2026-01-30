/**
 * Test utilities for working with Ink components and terminal output
 */

/**
 * Strip ANSI escape codes from text for plain text assertions
 */
export function stripAnsi(text: string): string {
  return text.replace(/\x1B\[[0-9;]*m/g, "");
}

/**
 * Check if text contains ANSI red color code
 */
export function hasRedColor(text: string): boolean {
  return /\x1B\[31m/.test(text);
}

/**
 * Check if text contains ANSI underline code
 */
export function hasUnderline(text: string): boolean {
  return /\x1B\[4m/.test(text);
}

/**
 * Check if text contains ANSI bold code
 */
export function hasBold(text: string): boolean {
  return /\x1B\[1m/.test(text);
}

/**
 * Check if text contains ANSI yellow color code
 */
export function hasYellowColor(text: string): boolean {
  return /\x1B\[33m/.test(text);
}

/**
 * Check if text contains ANSI cyan color code
 */
export function hasCyanColor(text: string): boolean {
  return /\x1B\[36m/.test(text);
}

/**
 * Check if text contains ANSI dim/gray code
 */
export function hasDimColor(text: string): boolean {
  return /\x1B\[2m/.test(text);
}

/**
 * Mock terminal dimensions for testing viewport-dependent components
 */
export function mockTerminalSize(rows: number, cols: number): void {
  Object.defineProperty(process.stdout, "rows", {
    value: rows,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(process.stdout, "columns", {
    value: cols,
    writable: true,
    configurable: true,
  });
}

/**
 * Wait for async re-render after user input simulation
 */
export function waitForRender(ms: number = 100): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Restore original terminal size after tests
 */
export function restoreTerminalSize(
  originalRows: number | undefined,
  originalCols: number | undefined,
): void {
  if (originalRows !== undefined) {
    Object.defineProperty(process.stdout, "rows", {
      value: originalRows,
      writable: true,
      configurable: true,
    });
  }
  if (originalCols !== undefined) {
    Object.defineProperty(process.stdout, "columns", {
      value: originalCols,
      writable: true,
      configurable: true,
    });
  }
}
