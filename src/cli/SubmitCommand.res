// AIDEV-NOTE: Main submit command implementation - three-phase approach
// Phase 1: Analyze submission requirements (which bookmarks need what)
// Phase 2: Resolve bookmark selections (user chooses from multi-bookmark segments)
// Phase 3: Execute the submission plan (push bookmarks, create/update PRs)
@module("process") external exit: int => unit = "exit"
@module("../lib/jjUtils.js")
external buildChangeGraph: JJTypes.jjFunctions => promise<JJTypes.changeGraph> = "buildChangeGraph"

type prContent = {title: string}

type bookmarkNeedingPR = {
  bookmark: JJTypes.bookmark,
  baseBranchOptions: array<string>,
  prContent: prContent,
}

type repoInfo = {
  owner: string,
  repo: string,
}

type pullRequestBaseOrHead = {
  label: string,
  ref: string,
  sha: string,
}

type pullRequest = {
  id: string,
  html_url: string,
  title: string,
  body: option<string>,
  base: pullRequestBaseOrHead,
  head: pullRequestBaseOrHead,
  draft: bool,
}

type bookmarkNeedingPRBaseUpdate = {
  bookmark: JJTypes.bookmark,
  currentBaseBranch: string,
  expectedBaseBranchOptions: array<string>,
  pr: pullRequest,
}

type submissionPlan = {
  targetBookmark: string,
  bookmarksToSubmit: array<JJTypes.bookmark>,
  bookmarksNeedingPush: array<JJTypes.bookmark>,
  bookmarksNeedingPR: array<bookmarkNeedingPR>,
  bookmarksNeedingPRBaseUpdate: array<bookmarkNeedingPRBaseUpdate>,
  repoInfo: repoInfo,
  existingPRs: Map.t<string, option<pullRequest>>,
  remoteName: string,
}

type submissionCallbacks = {
  onBookmarkValidated: option<string => unit>,
  onAnalyzingStack: option<string => unit>,
  onStackFound: option<array<JJTypes.bookmark> => unit>,
  onCheckingPRs: option<array<JJTypes.bookmark> => unit>,
  onPlanReady: option<submissionPlan => unit>,
  onPushStarted: option<(JJTypes.bookmark, string) => unit>,
  onPushCompleted: option<(JJTypes.bookmark, string) => unit>,
  onPRStarted: option<(JJTypes.bookmark, string, string) => unit>,
  onPRCompleted: option<(JJTypes.bookmark, pullRequest) => unit>,
  onPRBaseUpdateStarted: option<(JJTypes.bookmark, string, string) => unit>,
  onPRBaseUpdateCompleted: option<(JJTypes.bookmark, pullRequest) => unit>,
  onError: option<(Exn.t, string) => unit>,
}

type createdOrUpdatedPr = {
  bookmark: JJTypes.bookmark,
  pr: pullRequest,
}

type errorWithContext = {
  error: Exn.t,
  context: string,
}

type submissionResult = {
  success: bool,
  pushedBookmarks: array<JJTypes.bookmark>,
  createdPRs: array<createdOrUpdatedPr>,
  updatedPRs: array<createdOrUpdatedPr>,
  errors: array<errorWithContext>,
}

// AIDEV-NOTE: External bindings for new three-phase submission API

@module("../lib/submit.js")
external analyzeSubmissionGraph: (JJTypes.changeGraph, string) => JJTypes.submissionAnalysis =
  "analyzeSubmissionGraph"

@module("../lib/submit.js")
external createSubmissionPlan: (
  JJTypes.jjFunctions,
  'githubConfig,
  array<JJTypes.narrowedBookmarkSegment>,
  string,
  option<'planCallbacks>,
  option<bool>,
  option<bool>,
) => promise<submissionPlan> = "createSubmissionPlan"

@module("../lib/submit.js")
external createNarrowedSegments: (
  array<JJTypes.bookmark>,
  JJTypes.submissionAnalysis,
) => array<JJTypes.narrowedBookmarkSegment> = "createNarrowedSegments"

@module("../lib/submit.js")
external executeSubmissionPlan: (
  JJTypes.jjFunctions,
  submissionPlan,
  'githubConfig,
  option<'executionCallbacks>,
  option<bool>,
) => promise<submissionResult> = "executeSubmissionPlan"

@module("../lib/submit.js")
external getGitHubConfig: (JJTypes.jjFunctions, string) => promise<'githubConfig> =
  "getGitHubConfig"

@module("../lib/submit.js")
external getExistingPRs: ('octokit, string, string, array<JJTypes.bookmark>) => promise<
  Map.t<string, option<pullRequest>>,
> = "getExistingPRs"

type submitOptions = {
  dryRun?: bool,
  draft?: bool,
  remote?: string,
  fetchDescription?: bool,
  forceDescription?: bool,
}

/**
 * Format bookmark status for display
 */
let formatBookmarkStatus = (
  bookmark: JJTypes.bookmark,
  existingPRs: Map.t<string, option<pullRequest>>,
): string => {
  let hasExistingPR = Map.get(existingPRs, bookmark.name)

  `📋 ${bookmark.name}: ${bookmark.hasRemote
      ? "has remote"
      : "needs push"}, ${hasExistingPR->Option.isSome ? "has PR" : "needs PR"}`
}

/**
 * Create execution callbacks for console output during plan execution
 */
let createExecutionCallbacks = (): 'executionCallbacks => {
  {
    "onPushStarted": Some(
      (bookmark: JJTypes.bookmark, remote: string) => {
        Console.log(`Pushing ${bookmark.name} to ${remote}...`)
      },
    ),
    "onPushCompleted": Some(
      (bookmark: JJTypes.bookmark, remote: string) => {
        Console.log(`✅ Successfully pushed ${bookmark.name} to ${remote}`)
      },
    ),
    "onPRStarted": Some(
      (bookmark: JJTypes.bookmark, title: string, base: string) => {
        Console.log(`Creating PR: ${bookmark.name} -> ${base}`)
        Console.log(`   Title: "${title}"`)
      },
    ),
    "onPRCompleted": Some(
      (bookmark: JJTypes.bookmark, pr: pullRequest) => {
        Console.log(`✅ Created PR for ${bookmark.name}: ${pr.html_url}`)
        Console.log(`   Title: ${pr.title}`)
        Console.log(`   Base: ${pr.base.ref} <- Head: ${pr.head.ref}`)
      },
    ),
    "onPRBaseUpdateStarted": Some(
      (bookmark: JJTypes.bookmark, currentBase: string, expectedBase: string) => {
        Console.log(
          `Updating PR base for ${bookmark.name} from ${currentBase} to ${expectedBase}...`,
        )
      },
    ),
    "onPRBaseUpdateCompleted": Some(
      (bookmark: JJTypes.bookmark, pr: pullRequest) => {
        Console.log(`✅ Updated PR base for ${bookmark.name}: ${pr.html_url}`)
        Console.log(`   New Base: ${pr.base.ref} <- Head: ${pr.head.ref}`)
      },
    ),
    "onPRDescriptionUpdateStarted": Some(
      (bookmark: JJTypes.bookmark, reason: string) => {
        let reasonText = reason == "forced" ? " (forced)" : ""
        Console.log(`Updating PR description for ${bookmark.name}${reasonText}...`)
      },
    ),
    "onPRDescriptionUpdateCompleted": Some(
      (bookmark: JJTypes.bookmark, pr: pullRequest) => {
        Console.log(`✅ Updated PR description for ${bookmark.name}: ${pr.html_url}`)
      },
    ),
    "onPRDescriptionSkipped": Some(
      (bookmark: JJTypes.bookmark, reason: string) => {
        switch reason {
        | "modified" =>
          Console.warn(
            `⚠️  Skipping PR description update for ${bookmark.name} - description was modified on GitHub. Use --force-description to override.`,
          )
        | "no-hash" =>
          Console.warn(
            `⚠️  Skipping PR description update for ${bookmark.name} - no tracking data. Use --force-description to override.`,
          )
        | _ => ()
        }
      },
    ),
    "onError": Some(
      (error: Exn.t, context: string) => {
        let errorMessage = error->Exn.message->Option.getOr("Unknown error")
        Console.error(`❌ Error (${context}): ${errorMessage}`)
      },
    ),
  }
}

/**
 * Fetch PR description from GitHub and update local jj commit description
 */
let fetchDescriptionFromGitHub = async (
  jjFunctions: JJTypes.jjFunctions,
  githubConfig: 'githubConfig,
  bookmark: JJTypes.bookmark,
  existingPRs: Map.t<string, option<pullRequest>>,
) => {
  Console.log(`📥 Fetching PR description from GitHub for ${bookmark.name}...`)

  let prOption = existingPRs->Map.get(bookmark.name)

  switch prOption {
  | None =>
    Console.error(`❌ No PR exists for bookmark ${bookmark.name}. Create one first with submit.`)
    exit(1)
  | Some(None) =>
    Console.error(`❌ No PR exists for bookmark ${bookmark.name}. Create one first with submit.`)
    exit(1)
  | Some(Some(pr)) =>
    // Construct new description from PR title and body
    let prBody = switch pr.body {
    | Some(b) => b
    | None => ""
    }
    let newDescription = pr.title ++ "\n\n" ++ prBody

    // Update jj commit description
    Console.log(`📝 Updating local commit description for ${bookmark.name}...`)
    await jjFunctions.setDescription(bookmark.name, newDescription)

    Console.log(`✅ Successfully updated commit description for ${bookmark.name}`)
  }
}

let runSubmit = async (
  jjFunctions: JJTypes.jjFunctions,
  bookmarkName: string,
  changeGraph: JJTypes.changeGraph,
  dryRun: bool,
  draft: bool,
  remote: string,
  forceDescription: bool,
) => {
  // PHASE 1: Analyze the submission graph
  Console.log(`🔍 Analyzing submission requirements for: ${bookmarkName}`)
  let analysis = analyzeSubmissionGraph(changeGraph, bookmarkName)

  Console.log(
    `✅ Found stack with ${analysis.relevantSegments->Array.length->Int.toString} segment(s)`,
  )

  // PHASE 2: Resolve bookmark selections (CLI handles user interaction)
  let resolvedBookmarks = await Utils.resolveBookmarkSelections(analysis)

  Console.log(`🔑 Getting GitHub authentication...`)
  let githubConfig = await getGitHubConfig(jjFunctions, remote)

  Console.log(`📋 Creating submission plan...`)
  let narrowedSegments = createNarrowedSegments(resolvedBookmarks, analysis)
  let plan = await createSubmissionPlan(
    jjFunctions,
    githubConfig,
    narrowedSegments,
    remote,
    None,
    Some(draft),
    Some(forceDescription),
  )

  // Display plan summary
  Console.log(`📍 GitHub repository: ${plan.repoInfo.owner}/${plan.repoInfo.repo}`)
  resolvedBookmarks->Array.forEach(bookmark => {
    Console.log(formatBookmarkStatus(bookmark, plan.existingPRs))
  })

  // If this is a dry run, we're done after showing the plan
  if dryRun {
    Console.log("\n🧪 DRY RUN - Simulating all operations:")
    Console.log("="->String.repeat(50))

    if plan.bookmarksNeedingPush->Array.length > 0 {
      Console.log(
        `📤 Would push: ${plan.bookmarksNeedingPush->Array.length->Int.toString} bookmark(s)`,
      )
      plan.bookmarksNeedingPush->Array.forEach(bookmark => {
        Console.log(`   • ${bookmark.name}`)
      })
    }

    if plan.bookmarksNeedingPR->Array.length > 0 {
      Console.log(`📝 Would create: ${plan.bookmarksNeedingPR->Array.length->Int.toString} PR(s)`)
      plan.bookmarksNeedingPR->Array.forEach(item => {
        Console.log(
          `   • ${item.bookmark.name} (base: ${item.baseBranchOptions->Array.join(" or ")})`,
        )
      })
    }

    if plan.bookmarksNeedingPRBaseUpdate->Array.length > 0 {
      Console.log(
        `🔄 Would update: ${plan.bookmarksNeedingPRBaseUpdate
          ->Array.length
          ->Int.toString} PR base(s)`,
      )
      plan.bookmarksNeedingPRBaseUpdate->Array.forEach(item => {
        Console.log(
          `   • ${item.bookmark.name}: ${item.currentBaseBranch} → ${item.expectedBaseBranchOptions->Array.join(
              " or ",
            )}`,
        )
      })
    }

    Console.log("="->String.repeat(50))
    Console.log(`✅ Dry run completed successfully!`)
  } else {
    // PHASE 3: Execute the plan
    let executionCallbacks = createExecutionCallbacks()
    let result = await executeSubmissionPlan(
      jjFunctions,
      plan,
      githubConfig,
      Some(executionCallbacks),
      Some(forceDescription),
    )

    if result.success {
      Console.log(`\n🎉 Successfully submitted stack up to ${bookmarkName}!`)

      if result.pushedBookmarks->Array.length > 0 {
        Console.log(
          `   📤 Pushed: ${result.pushedBookmarks->Array.map(b => b.name)->Array.join(", ")}`,
        )
      }

      if result.createdPRs->Array.length > 0 {
        let createdPrBookmarks = result.createdPRs->Array.map(pr => pr.bookmark.name)
        Console.log(`   📝 Created PRs: ${createdPrBookmarks->Array.join(", ")}`)
      }

      if result.updatedPRs->Array.length > 0 {
        let updatedPrBookmarks = result.updatedPRs->Array.map(pr => pr.bookmark.name)
        Console.log(`   🔄 Updated PRs: ${updatedPrBookmarks->Array.join(", ")}`)
      }

      if result.errors->Array.length > 0 {
        Console.error(`\n⚠️ Submission completed with errors:`)
        result.errors->Array.forEach(({error: err, context}) => {
          let errorMessage = err->Exn.message->Option.getOr("Unknown error")
          Console.error(`   • ${context}: ${errorMessage}`)
        })
      }
    } else {
      // Error should have been printed already by onError callback
      exit(1)
    }
  }
}

/**
 * Main submit command function
 */
let submitCommand = async (
  jjFunctions: JJTypes.jjFunctions,
  jjConfig: JJTypes.jjConfig,
  bookmarkName: string,
  ~options: option<submitOptions>=?,
): unit => {
  let dryRun = switch options {
  | Some({?dryRun}) => dryRun->Option.getOr(false)
  | None => false
  }
  let draft = switch options {
  | Some({?draft}) => draft->Option.getOr(false)
  | None => false
  }
  let fetchDescription = switch options {
  | Some({?fetchDescription}) => fetchDescription->Option.getOr(false)
  | None => false
  }
  let forceDescription = switch options {
  | Some({?forceDescription}) => forceDescription->Option.getOr(false)
  | None => false
  }
  let remote = switch options {
  | Some({?remote}) =>
    switch remote {
    | Some(r) => r
    | None => Js.Exn.raiseError("Remote is required but not provided")
    }
  | None => Js.Exn.raiseError("Options with remote are required")
  }

  if dryRun {
    Console.log(`🧪 DRY RUN: Simulating submission of bookmark: ${bookmarkName}`)
  } else {
    Console.log(`🚀 Submitting bookmark: ${bookmarkName}`)

    if jjConfig.autoFetch {
      Console.log("Fetching from remote...")
      try {
        await jjFunctions.gitFetch()
      } catch {
      | Exn.Error(error) =>
        Console.error(
          "Error fetching from remote: " ++ error->Exn.message->Option.getOr("Unknown error"),
        )
      }
    }
  }

  Console.log("Building change graph from user bookmarks...")
  let changeGraph = await buildChangeGraph(jjFunctions)

  // AIDEV-NOTE: Show user message if any bookmarks were excluded due to merge commits
  if changeGraph.excludedBookmarkCount > 0 {
    Console.log(
      `ℹ️  Found ${changeGraph.excludedBookmarkCount->Int.toString} bookmarks on merge commits or their descendants, ignoring.
   jj-stack works with linear stacking workflows. Consider using 'jj rebase' to linearize your history before creating stacked pull requests.`,
    )
    Console.log() // add space after the message
  }

  // If --fetch-description flag is set, fetch and update local description, then exit
  if fetchDescription {
    // Get target bookmark
    let targetBookmark = changeGraph.bookmarks->Map.get(bookmarkName)

    switch targetBookmark {
    | None =>
      Console.error(`❌ Bookmark ${bookmarkName} not found`)
      exit(1)
    | Some(bookmark) =>
      // Get GitHub config
      Console.log(`🔑 Getting GitHub authentication...`)
      let githubConfig = await getGitHubConfig(jjFunctions, remote)

      // Get existing PRs (access githubConfig fields using JS object notation)
      let octokit = githubConfig["octokit"]
      let owner = githubConfig["owner"]
      let repo = githubConfig["repo"]
      let existingPRs = await getExistingPRs(octokit, owner, repo, [bookmark])

      // Fetch and update description
      await fetchDescriptionFromGitHub(jjFunctions, githubConfig, bookmark, existingPRs)

      // Exit after fetching - don't continue with submission
      Console.log("✅ Description updated. Run submit again to push changes.")
    }
  } else {
    await runSubmit(jjFunctions, bookmarkName, changeGraph, dryRun, draft, remote, forceDescription)
  }
}
