import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  PUBLISHED_ORIGIN,
  TRACKED_BRANCH,
  TRACKED_REPOSITORY,
  publicationState,
  commitAttribution,
} from "./github-status";

type GitHubCommit = {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name: string; date: string } | null };
  author: { login: string } | null;
};

export const getGitHubCommits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const projectKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["GITHUB_API_KEY"];
    if (!projectKey || !connectionKey) throw new Error("សូមភ្ជាប់ GitHub ក្នុង Lovable ជាមុន។");
    async function github<T>(path: string): Promise<T> {
      const response = await fetch(
        `https://connector-gateway.lovable.dev/github/repos/${TRACKED_REPOSITORY}/${path}`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${projectKey}`,
            "X-Connection-Api-Key": connectionKey ?? "",
          },
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        const body = await response.text();
        console.error(`GitHub [${response.status}]: ${body}`);
        throw new Error(`GitHub [${response.status}]: ${body}`);
      }
      return response.json() as Promise<T>;
    }
    const commits = await github<GitHubCommit[]>(`commits?sha=${TRACKED_BRANCH}&per_page=30`);
    let published: string | null = null;
    let comparison: string | undefined;
    let ahead = 0;
    try {
      const response = await fetch(`${PUBLISHED_ORIGIN}/api/public/revision`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) {
        const revision = (await response.json()) as { revision?: unknown };
        if (typeof revision.revision === "string" && /^[a-f0-9]{40}$/.test(revision.revision))
          published = revision.revision;
      }
      const latest = commits[0];
      if (published && latest && published !== latest.sha) {
        const result = await github<{ status: string; ahead_by: number }>(
          `compare/${published}...${latest.sha}`,
        );
        comparison = result.status;
        ahead = result.ahead_by;
      }
    } catch (error) {
      console.warn(
        "Published revision comparison unavailable",
        error instanceof Error ? error.message : "unknown",
      );
    }
    return {
      repository: TRACKED_REPOSITORY,
      branch: TRACKED_BRANCH,
      published,
      status: publicationState(commits[0]?.sha ?? "", published, comparison),
      ahead,
      checkedAt: new Date().toISOString(),
      commits: commits.map((c) => ({
        sha: c.sha,
        url: c.html_url,
        message: c.commit.message,
        author: c.author?.login ?? c.commit.author?.name ?? "GitHub",
        date: c.commit.author?.date ?? null,
        attribution: commitAttribution(c.commit.message),
      })),
    };
  });
