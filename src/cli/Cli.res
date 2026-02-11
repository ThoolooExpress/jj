@scope("process") @val external argv: array<string> = "argv"
@scope("process") @val external exit: int => unit = "exit"

// AIDEV-NOTE: Main CLI entry point implementing all jj-stack commands:
// - Default (no args): Interactive change graph analysis and stack selection
// - submit <bookmark> [--dry-run]: Submit bookmark stack as PRs
// - auth test: Validate GitHub authentication setup
// - auth help: Show authentication setup instructions
// - help/--help/-h: Display command usage information

// AIDEV-NOTE: Central jjFunctions initialization for dependency injection pattern
@module("../lib/jjUtils.js")
external createJjFunctions: JJTypes.jjConfig => JJTypes.jjFunctions = "createJjFunctions"
@module("../lib/jjUtils.js")
external isGitHubRemote: string => bool = "isGitHubRemote"

type jjStackConfig = {
  autoFetch: bool,
  slackIntro: string,
  slackClosing: string,
}
@module("../lib/config.js")
external readConfig: unit => promise<jjStackConfig> = "readConfig"

@unboxed type argumentValue = String(string) | Boolean(bool)

type parseArgsResult = {"values": Js.Dict.t<argumentValue>, "positionals": array<string>}

@module("node:util")
external parseArgs: Js.t<{..}> => parseArgsResult = "parseArgs"

let help = `🔧 jj-stack - Jujutsu Git workflow automation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

USAGE:
  jj-stack [COMMAND] [OPTIONS]

COMMANDS:
  submit <bookmark>     Submit a bookmark and all downstack bookmarks as PRs
    --dry-run           Show what would be done without making changes
    --draft             Create PRs as drafts
    --remote <name>     Use the specified Git remote (must be a GitHub remote)
    --no-fetch          Skip automatic git fetch before running
    --fetch-description Fetch PR description from GitHub and update local commit
    --force-description Force overwrite GitHub PR descriptions with local commit descriptions

  slack <bookmark>      Generate a Slack message for PR review requests
    --remote <name>     Use the specified Git remote (must be a GitHub remote)

  config get <key>      Get a config value
  config set <key> <value>  Set a config value
  config list           List all config values
                        Available keys: autoFetch, slackIntro, slackClosing

  auth test             Test GitHub authentication
  auth help             Show authentication help

  help, --help, -h      Show this help message

GLOBAL OPTIONS:
  --no-fetch            Skip automatic git fetch (can be made persistent with config)

DEFAULT BEHAVIOR:
  Running jj-stack without arguments analyzes and displays the current
  graph of stacked bookmarks.

EXAMPLES:
  jj-stack                        # Show change graph
  jj-stack --no-fetch             # Show change graph without fetching
  jj-stack submit feature-branch  # Submit feature-branch and downstack as PRs
  jj-stack submit feature-branch --dry-run  # Preview what would be done
  jj-stack submit feature-branch --draft    # Create PRs as drafts
  jj-stack submit feature-branch --remote upstream  # Use a specific remote
  jj-stack slack feature-branch   # Generate Slack message for PR reviews
  jj-stack config set autoFetch false  # Disable auto-fetch permanently
  jj-stack auth test              # Test GitHub authentication

For more information, visit: https://github.com/keanemind/jj-stack
`

// AIDEV-NOTE: Phase 5 - Async remote resolution with interactive selection for multiple GitHub remotes
let resolveRemoteName = async (
  remotes: array<JJTypes.gitRemote>,
  userSpecified: option<string>,
): string => {
  switch userSpecified {
  | Some(remoteName) => {
      let foundRemote = remotes->Array.find(r => r.name == remoteName)
      switch foundRemote {
      | Some(remote) => {
          if !isGitHubRemote(remote.url) {
            Console.error(
              `❌ Remote '${remoteName}' is not a GitHub remote. Only GitHub remotes are supported.`,
            )
            exit(1)
            Js.Exn.raiseError("") // unreachable
          }
          remoteName
        }
      | None => {
          Console.error(`❌ Remote '${remoteName}' does not exist.`)
          exit(1)
          Js.Exn.raiseError("")
        }
      }
    }
  | None => {
      let githubRemotes = remotes->Array.filter(r => isGitHubRemote(r.url))
      switch githubRemotes->Array.length {
      | 0 => {
          Console.error("❌ No GitHub remotes found. At least one GitHub remote is required.")
          exit(1)
          Js.Exn.raiseError("")
        }
      | 1 => Belt.Array.getExn(githubRemotes, 0).name
      | _ => {
          // AIDEV-NOTE: Multiple GitHub remotes - use interactive selection
          Console.log(`🔀 Multiple GitHub remotes found, opening interactive selector...`)
          Console.log() // add space before the component

          await Promise.make((resolve, _reject) => {
            let inkInstanceRef: ref<option<InkBindings.inkInstance>> = ref(None)

            let component =
              <RemoteSelectionComponent
                remotes={githubRemotes}
                onComplete={selectedRemoteName => {
                  // Clean up the component first
                  switch inkInstanceRef.contents {
                  | Some(instance) => instance.unmount()
                  | None => ()
                  }
                  resolve(selectedRemoteName)
                }}
              />

            let inkInstance = InkBindings.render(component)
            inkInstanceRef := Some(inkInstance)
          })
        }
      }
    }
  }
}

@genType
let main = async () => {
  try {
    // AIDEV-NOTE: Read config file to get user preferences
    let config = await readConfig()

    let parsed = parseArgs({
      "options": {
        "remote": {"type": "string"},
        "dry-run": {"type": "boolean", "default": false},
        "draft": {"type": "boolean", "default": false},
        "help": {"type": "boolean", "short": "h", "default": false},
        "no-fetch": {"type": "boolean", "default": false},
        "fetch-description": {"type": "boolean", "default": false},
        "force-description": {"type": "boolean", "default": false},
      },
      "allowPositionals": true,
    })

    let positionals = parsed["positionals"]
    let command = Belt.Array.get(positionals, 0)
    let subArg = Belt.Array.get(positionals, 1)

    let remoteOpt = switch Js.Dict.get(parsed["values"], "remote") {
    | Some(remote) =>
      switch remote {
      | String(b) => Some(b)
      | _ => Exn.raiseError("--remote was used as a boolean")
      }
    | None => None
    }
    let isDryRun = switch Js.Dict.get(parsed["values"], "dry-run") {
    | Some(dryRun) =>
      switch dryRun {
      | Boolean(b) => b
      | _ => Exn.raiseError("--dry-run was used as a string")
      }
    | None => false
    }
    let isDraft = switch Js.Dict.get(parsed["values"], "draft") {
    | Some(draft) =>
      switch draft {
      | Boolean(b) => b
      | _ => Exn.raiseError("--draft was used as a string")
      }
    | None => false
    }
    let isHelp = switch Js.Dict.get(parsed["values"], "help") {
    | Some(help) =>
      switch help {
      | Boolean(b) => b
      | _ => Exn.raiseError("--help was used as a string")
      }
    | None => false
    }
    let noFetch = switch Js.Dict.get(parsed["values"], "no-fetch") {
    | Some(noFetch) =>
      switch noFetch {
      | Boolean(b) => b
      | _ => Exn.raiseError("--no-fetch was used as a string")
      }
    | None => false
    }
    let fetchDescription = switch Js.Dict.get(parsed["values"], "fetch-description") {
    | Some(fetchDesc) =>
      switch fetchDesc {
      | Boolean(b) => b
      | _ => Exn.raiseError("--fetch-description was used as a string")
      }
    | None => false
    }
    let forceDescription = switch Js.Dict.get(parsed["values"], "force-description") {
    | Some(forceDesc) =>
      switch forceDesc {
      | Boolean(b) => b
      | _ => Exn.raiseError("--force-description was used as a string")
      }
    | None => false
    }

    // Validate conflicting flags
    if fetchDescription && forceDescription {
      Console.error("❌ Cannot use both --fetch-description and --force-description")
      exit(1)
    }

    // AIDEV-NOTE: Determine autoFetch: --no-fetch flag overrides config
    let autoFetch = if noFetch {
      false
    } else {
      config.autoFetch
    }

    // AIDEV-NOTE: Handle commands that don't need remote resolution first
    switch command {
    | Some("config") =>
      await ConfigCommand.configCommand(
        subArg,
        Belt.Array.get(positionals, 2),
        Belt.Array.get(positionals, 3),
      )
      exit(0)
    | Some("auth") =>
      if isHelp {
        AuthCommand.authHelpCommand()
      } else {
        switch subArg {
        | Some("test") => await AuthCommand.authTestCommand()
        | _ => AuthCommand.authHelpCommand()
        }
      }
      exit(0)
    | Some("help") => {
        Console.log(help)
        exit(0)
      }
    | _ => () // Continue to remote-requiring commands
    }

    // AIDEV-NOTE: Initialize JJ functions once during CLI startup for efficiency
    let jjPathResult = await Utils.getJJPath()
    let jjConfig: JJTypes.jjConfig = {
      binaryPath: jjPathResult.filepath,
      autoFetch: autoFetch,
    }
    let jjFunctions = createJjFunctions(jjConfig)

    // AIDEV-NOTE: Resolve remote name for commands that need it
    let remotes = await jjFunctions.getGitRemoteList()
    let remoteName = await resolveRemoteName(remotes, remoteOpt)

    switch command {
    | None =>
      if isHelp {
        Console.log(help)
      } else {
        await AnalyzeCommand.analyzeCommand(
          jjFunctions,
          jjConfig,
          ~remote=remoteName,
          ~dryRun=isDryRun,
        )
      }
    | Some(cmd) =>
      switch cmd {
      | "submit" =>
        if isHelp {
          Console.error("Usage: jj-stack submit <bookmark-name> [--dry-run] [--draft] [--remote <name>]")
        } else {
          switch subArg {
          | Some(bookmarkName) =>
            await SubmitCommand.submitCommand(
              jjFunctions,
              jjConfig,
              bookmarkName,
              ~options={
                dryRun: isDryRun,
                draft: isDraft,
                remote: remoteName,
                fetchDescription: fetchDescription,
                forceDescription: forceDescription,
              },
            )
          | None => {
              Console.error("Usage: jj-stack submit <bookmark-name> [--dry-run] [--draft] [--remote <name>]")
              exit(1)
            }
          }
        }
      | "slack" =>
        if isHelp {
          Console.error("Usage: jj-stack slack <bookmark-name> [--remote <name>]")
        } else {
          switch subArg {
          | Some(bookmarkName) =>
            await SlackCommand.slackCommand(
              jjFunctions,
              bookmarkName,
              remoteName,
              config.slackIntro,
              config.slackClosing,
            )
          | None => {
              Console.error("Usage: jj-stack slack <bookmark-name> [--remote <name>]")
              exit(1)
            }
          }
        }
      | _ => {
          Console.error(`Unrecognized command: ${cmd}\n`)
          Console.log(help)
        }
      }
    }
  } catch {
  | Exn.Error(error) =>
    switch Exn.message(error) {
    | Some(message) => {
        Console.error("An error occurred: " ++ message)
        exit(1)
      }
    | None => {
        Console.error("An unknown error occurred.")
        exit(1)
      }
    }
  | _ => {
      Console.error("An unknown error occurred.")
      exit(1)
    }
  }
}
