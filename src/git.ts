/**
 * Git operations for fetching commit data.
 */

import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

import {
  cleanCommitMessage,
  formatGitDate,
  formatProjectName,
  getMonthStartForGit,
} from "./utils.ts";

export interface Commit {
  repo: string;
  repo_raw: string;
  hash: string;
  full_hash: string;
  author: string;
  email: string;
  message: string;
  raw_message: string;
  date: string;
}

export class GitCommitFetcher {
  private readonly maxCommits: number | null;
  private readonly prevMonth: boolean;

  constructor(maxCommits: number | null = null, prevMonth = false) {
    this.maxCommits = maxCommits;
    this.prevMonth = prevMonth;
  }

  /** Check if a path is a valid git repository. */
  isGitRepo(path: string): boolean {
    const gitDir = join(path, ".git");
    return existsSync(gitDir);
  }

  /**
   * Get the first day of the current (or previous) month for git log.
   * Git's --since excludes the start date, so we subtract 1 day.
   */
  getMonthStart(): string {
    return getMonthStartForGit(this.prevMonth ? -1 : 0);
  }

  /** Run a git log command and return its stdout, or null on failure. */
  private runGitLog(repoPath: string, args: string[]): string | null {
    const result = spawnSync("git", ["-C", repoPath, "log", ...args], {
      encoding: "utf-8",
    });
    if (result.status !== 0) {
      console.error(`⚠️ Error reading git log in ${repoPath}: ${result.stderr}`);
      return null;
    }
    return result.stdout;
  }

  /** Get all commits from the current month for a repository. */
  getCommitsForMonth(repoPath: string): Commit[] {
    if (!this.isGitRepo(repoPath)) {
      console.log(`⚠️ Skipping: ${repoPath} is not a valid git repository`);
      return [];
    }

    try {
      const monthStart = this.getMonthStart();

      // Get only commit hashes first (faster).
      const hashArgs = ["--since", monthStart, "--format=%H"];
      if (this.maxCommits) {
        hashArgs.unshift(`-${this.maxCommits}`);
      }

      const hashOutput = this.runGitLog(repoPath, hashArgs);
      if (hashOutput === null) return [];

      const hashes = hashOutput.trim().split("\n").filter(Boolean);
      if (hashes.length === 0) return [];

      // Then get full details for each commit.
      const args = ["--since", monthStart, "--pretty=format:%H|%an|%ae|%s|%ad", "--no-patch"];
      if (this.maxCommits) {
        args.unshift(`-${this.maxCommits}`);
      }

      const output = this.runGitLog(repoPath, args);
      if (output === null) return [];

      const trimmed = output.trim();
      if (!trimmed) return [];

      const projectName = formatProjectName(repoPath);
      const commits: Commit[] = [];

      for (const line of trimmed.split("\n")) {
        const commit = this.parseCommitLine(line, projectName, repoPath);
        if (commit) commits.push(commit);
      }

      return commits;
    } catch (err) {
      console.error(`⚠️ Error in ${repoPath}: ${(err as Error).message}`);
      return [];
    }
  }

  /** Parse a single git log line. */
  private parseCommitLine(
    line: string,
    projectName: string,
    repoPath: string
  ): Commit | null {
    // Split on "|" like Python's split("|", 4): the message may itself
    // contain "|", and the date is everything after the 4th separator.
    const parts = line.split("|");
    if (parts.length < 5) return null;

    const hashVal = parts[0] ?? "";
    const author = parts[1] ?? "";
    const email = parts[2] ?? "";
    const message = parts.slice(3, -1).join("|");
    const date = parts[parts.length - 1] ?? "";

    return {
      repo: projectName,
      repo_raw: repoPath.split(/[\\/]/).pop() ?? repoPath,
      hash: hashVal.slice(0, 8),
      full_hash: hashVal,
      author,
      email,
      message: cleanCommitMessage(message),
      raw_message: message,
      date: formatGitDate(date),
    };
  }

  /** Fetch commits from all repositories. */
  fetchAllRepos(repos: string[]): Commit[] {
    const allCommits: Commit[] = [];

    // Filter valid repos first.
    const validRepos: string[] = [];
    for (let repoPath of repos) {
      if (repoPath.startsWith("~")) {
        repoPath = join(homedir(), repoPath.slice(1));
      }

      if (!existsSync(repoPath)) {
        console.log(`⚠️ Skipping: ${repoPath} does not exist`);
        continue;
      }

      if (!this.isGitRepo(repoPath)) {
        console.log(`⚠️ Skipping: ${repoPath} is not a valid git repository`);
        continue;
      }

      validRepos.push(repoPath);
    }

    if (validRepos.length === 0) return [];

    console.log(`📂 Processing ${validRepos.length} repositories...`);
    console.log(`   📅 Including commits from: ${this.getMonthStart()} to today`);

    // Process each repo.
    for (const repoPath of validRepos) {
      const name = repoPath.split(/[\\/]/).pop() ?? repoPath;
      console.log(`   🔍 Scanning: ${name}`);
      const commits = this.getCommitsForMonth(repoPath);

      if (commits.length > 0) {
        allCommits.push(...commits);
        console.log(`      ✅ Found ${commits.length} commit(s)`);
      } else {
        console.log("      ℹ️ No commits found");
      }
    }

    return allCommits;
  }
}