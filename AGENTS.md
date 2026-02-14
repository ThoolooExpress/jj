# AGENTS.md - jj-stack

## Project Overview

**jj-stack** is a CLI tool for creating and managing stacked pull requests on GitHub when using Jujutsu (jj) version control locally.

**Repository**: https://github.com/keanemind/jj-stack
**Commands**: `jst` (recommended) or `jj-stack`

## Tech Stack

- **Runtime**: Node.js 18.3.0+
- **Languages**: TypeScript + ReScript (mixed codebase)
- **CLI Framework**: Ink (React for terminal UIs)
- **Testing**: Mocha with tsx loader
- **Build**: esbuild + ReScript compiler
- **APIs**: Octokit (GitHub API), jj CLI (via child_process)

## Repository Structure

```
src/
├── cli/              # CLI interface (mostly ReScript)
│   ├── *.res         # ReScript UI components and commands
│   └── *.test.ts     # Component tests (TypeScript)
└── lib/              # Core logic (TypeScript)
    ├── *.ts          # Business logic, jj utilities, GitHub integration
    ├── *.test.ts     # Unit tests
    └── testUtils/    # Mock factories and test fixtures
        ├── mockJjFunctions.ts    # Mock jj command execution
        ├── mockOctokit.ts        # Mock GitHub API
        └── fixtures.ts           # Test data
```

## Critical Rules for AI Agents

### Testing - CRITICAL ⚠️

**NEVER test the tool by running commands against:**

1. **The local jj/git repository** - Tests use mock factories, NOT real VCS commands
2. **Real GitHub API** - Tests use mock Octokit, NOT real GitHub
3. **Live network calls** - All external dependencies must be mocked

**Correct Testing Approach:**

- Use `createMockJjFunctions()` from `src/lib/testUtils/mockJjFunctions.ts`
- Use `createMockOctokit()` from `src/lib/testUtils/mockOctokit.ts`
- Use fixtures from `src/lib/testUtils/fixtures.ts`
- Test pure functions with controlled inputs
- Assert on function outputs, not external state

**Example:**

```typescript
// ✅ CORRECT
const mockJj = createMockJjFunctions({
  bookmarks: simpleStack.bookmarks,
  logEntries: simpleStack.logEntries,
});
const result = await buildChangeGraph(mockJj);
assert.strictEqual(result.stacks.length, 1);

// ❌ WRONG - Never do this
execSync("jj bookmark list"); // DO NOT run real jj commands in tests
octokit.rest.pulls.create(...); // DO NOT make real GitHub API calls
```

### Code Modification Rules

1. **Never commit secrets** - Use environment variables (GITHUB_TOKEN, GH_TOKEN)
2. **Never remove AIDEV- comments** - They provide AI guidance
3. **Ask before major changes** - Follow the Golden Rule: When unsure, ask the developer

### Version Control

This project uses **Jujutsu (jj)** for version control (evidenced by `.jj/` directory).

- Check `CLAUDE.md` for jj-specific VCS workflows
- Use the `jj-vcs-manager` subagent for all VCS operations
- Never manipulate the repository state during testing

## Development Practices

### AIDEV Anchor Comments

The codebase uses structured comments for AI guidance:

- `AIDEV-NOTE:` - Important context or explanations
- `AIDEV-TODO:` - Action items for future work
- `AIDEV-QUESTION:` - Clarifications needed

**Guidelines:**

- Grep for `AIDEV-*` before modifying related code
- Update relevant anchors when changing associated code
- Add anchors for complex, important, confusing, or potentially buggy code
- Never remove `AIDEV-NOTE` comments without explicit instruction

### Code Style

- **Mixed Languages**: CLI uses ReScript (.res), core library uses TypeScript (.ts)
- **No Emojis**: Keep code professional unless explicitly requested
- **Test Pattern**: Factory-based mocks with dependency injection
- **Comments**: Explain "why" not "what" (except public API docs)
- **Files**: End with newline

## Domain Concepts

### Jujutsu (jj) Terminology

- **Change**: A commit as it evolves over time (maintains identity across rebases)
- **Change ID**: Unique identifier for a change (12 letters, z-k range in logs)
- **Bookmark**: Named pointer to a commit (like Git branches but doesn't move with new commits)
- **Commit**: Snapshot + metadata (author, date, parents)
- **Stack**: Series of changes/bookmarks built on top of each other

**Key Differences from Git:**

- Bookmarks don't move when creating commits (unlike Git branches)
- Changes have stable identities across rebases
- `trunk()` revset finds main/master/trunk branch automatically

### jj-stack Workflow

1. User creates changes locally with jj
2. User adds bookmarks to define PR boundaries
3. `jst submit <bookmark>` analyzes the stack and:
   - Pushes bookmarks to remote
   - Creates/updates GitHub PRs with correct base branches
   - Links PRs together in a stack
4. After merging bottom PR, user rebases remaining stack

## Key Files

- [package.json](package.json) - Project metadata, scripts, dependencies
- [README.md](README.md) - User-facing documentation
- [DEVELOPMENT.md](DEVELOPMENT.md) - Detailed development guide, domain glossary
- [AUTHENTICATION.md](AUTHENTICATION.md) - GitHub auth setup details
- [CLAUDE.md](~/.claude/CLAUDE.md) - Global AI development instructions
- [CLAUDE.local.md](CLAUDE.local.md) - Project-specific AI instructions

## Build & Test Commands

```bash
npm run build      # Full production build (ReScript + TypeScript + esbuild)
npm run build:dev  # Development build with debugging
npm test           # Run all tests with Mocha
npm run res:dev    # Watch mode for ReScript compilation
```

## Environment Variables

- `GITHUB_TOKEN` or `GH_TOKEN` - GitHub personal access token
- `GITHUB_OWNER` - Override repository owner
- `GITHUB_REPO` - Override repository name
- `JJ_PATH` - Custom path to jj executable

## Resources

- Jujutsu CLI Reference: https://jj-vcs.github.io/jj/latest/cli-reference/
- Jujutsu Squash Workflow: https://steveklabnik.github.io/jujutsu-tutorial/real-world-workflows/the-squash-workflow.html
- Local jj docs: [jj-docs/](jj-docs/)

## Philosophy

**"We optimize for maintainability over cleverness. When in doubt, choose the boring solution."**

- Test public APIs, not implementation details
- Mock network boundaries, use real code otherwise
- Follow existing patterns in the codebase
- Simple, focused changes over premature abstractions
