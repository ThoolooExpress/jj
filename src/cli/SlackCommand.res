// AIDEV-NOTE: Slack command - generates a formatted message for PR review requests
// Analyzes the bookmark stack, fetches PR URLs, formats a Slack message, and copies to clipboard

@module("process") external exit: int => unit = "exit"

@module("../lib/jjUtils.js")
external buildChangeGraph: JJTypes.jjFunctions => promise<JJTypes.changeGraph> = "buildChangeGraph"

@module("../lib/submit.js")
external analyzeSubmissionGraph: (JJTypes.changeGraph, string) => JJTypes.submissionAnalysis =
  "analyzeSubmissionGraph"

@module("../lib/submit.js")
external getGitHubConfig: (JJTypes.jjFunctions, string) => promise<'githubConfig> =
  "getGitHubConfig"

@module("../lib/submit.js")
external getExistingPRs: ('octokit, string, string, array<JJTypes.bookmark>) => promise<
  Map.t<string, option<SubmitCommand.pullRequest>>,
> = "getExistingPRs"

type clipboardy = {write: string => promise<unit>}
@module("clipboardy") external clipboardy: clipboardy = "default"

/**
 * Format a Slack message for PR review requests
 */
let formatSlackMessage = (
  bookmarks: array<JJTypes.bookmark>,
  existingPRs: Map.t<string, option<SubmitCommand.pullRequest>>,
  intro: string,
  closing: string,
): string => {
  let lines = []

  // Add header
  lines->Array.push(intro)
  lines->Array.push("")

  // Process bookmarks in reverse order (bottom to top of stack)
  let reversedBookmarks = bookmarks->Array.toReversed

  reversedBookmarks->Array.forEach(bookmark => {
    let prOption = existingPRs->Map.get(bookmark.name)

    switch prOption {
    | Some(Some(pr)) => {
        // Format as: • PR Title - URL
        lines->Array.push(`• ${pr.title} - ${pr.html_url}`)
      }
    | _ => {
        // Bookmark doesn't have a PR yet, skip it
        ()
      }
    }
  })

  lines->Array.push("")
  lines->Array.push(closing)

  lines->Array.join("\n")
}

/**
 * Main slack command handler
 */
let slackCommand = async (
  jjFunctions: JJTypes.jjFunctions,
  bookmarkName: string,
  remote: string,
  slackIntro: string,
  slackClosing: string,
) => {
  try {
    Console.log(`🔍 Analyzing stack for bookmark: ${bookmarkName}`)

    // Build the change graph
    let changeGraph = await buildChangeGraph(jjFunctions)

    // Analyze submission requirements
    let analysis = try {
      analyzeSubmissionGraph(changeGraph, bookmarkName)
    } catch {
    | Exn.Error(error) => {
        let message = error->Exn.message->Option.getOr("Unknown error")
        Console.error(`❌ ${message}`)
        exit(1)
        Js.Exn.raiseError("") // unreachable
      }
    }

    // Collect all bookmarks from all segments
    let allBookmarks = []
    analysis.relevantSegments->Array.forEach(segment => {
      segment.bookmarks->Array.forEach(bookmark => {
        allBookmarks->Array.push(bookmark)
      })
    })

    Console.log(`📋 Found ${allBookmarks->Array.length->Int.toString} bookmark(s) in stack`)

    // Get GitHub config and fetch existing PRs
    Console.log(`🔑 Getting GitHub authentication...`)
    let githubConfig = await getGitHubConfig(jjFunctions, remote)

    Console.log(`📡 Fetching PR information from GitHub...`)
    let existingPRs = await getExistingPRs(
      githubConfig["octokit"],
      githubConfig["owner"],
      githubConfig["repo"],
      allBookmarks,
    )

    // Count PRs that exist
    let prCount = ref(0)
    existingPRs->Map.forEach(prOption => {
      switch prOption {
      | Some(_) => prCount := prCount.contents + 1
      | None => ()
      }
    })

    if prCount.contents == 0 {
      Console.error(`❌ No PRs found for bookmark stack. Create PRs first with 'jst submit ${bookmarkName}'.`)
      exit(1)
    }

    Console.log(`✅ Found ${prCount.contents->Int.toString} PR(s)`)

    // Generate Slack message
    let message = formatSlackMessage(allBookmarks, existingPRs, slackIntro, slackClosing)

    // Copy to clipboard
    Console.log(`📋 Copying to clipboard...`)
    await clipboardy.write(message)

    // Print the message
    Console.log("")
    Console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    Console.log("✅ Copied to clipboard! Message:")
    Console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    Console.log(message)
    Console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
  } catch {
  | Exn.Error(error) => {
      let message = error->Exn.message->Option.getOr("Unknown error")
      Console.error(`❌ Error: ${message}`)
      exit(1)
    }
  }
}
