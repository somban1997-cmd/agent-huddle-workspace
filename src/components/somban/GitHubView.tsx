import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  RefreshCw,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getGitHubCommits } from "@/lib/github.functions";
import { TRACKED_BRANCH, TRACKED_REPOSITORY } from "@/lib/github-status";

const dateLabel = (date: string) =>
  new Date(date).toLocaleString("km-KH", { dateStyle: "medium", timeStyle: "short" });

export function GitHubView() {
  const load = useServerFn(getGitHubCommits);
  const query = useQuery({
    queryKey: ["github", TRACKED_REPOSITORY, TRACKED_BRANCH],
    queryFn: () => load(),
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 1,
  });
  const data = query.data;
  const isCurrent = data?.status === "current";
  const needsUpdate = data?.status === "update";

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex min-h-12 shrink-0 items-center gap-2 border-b bg-panel px-3 sm:px-5">
        <GitBranch className="size-4 shrink-0 text-primary" />
        <h1 className="font-semibold">GitHub · Commit ថ្មីៗ</h1>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto shrink-0"
          title="ពិនិត្យ commit ថ្មី"
          aria-label="ពិនិត្យ commit ថ្មី"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw
            className={query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}
          />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl px-3 py-5 sm:px-6">
          <div className="flex flex-wrap items-center gap-3 border-b pb-4">
            <Button
              asChild
              variant="link"
              className="h-auto max-w-full justify-start p-0 text-left whitespace-normal break-all"
            >
              <a
                href={`https://github.com/${TRACKED_REPOSITORY}/commits/${TRACKED_BRANCH}`}
                target="_blank"
                rel="noreferrer"
              >
                {TRACKED_REPOSITORY}
                <ExternalLink />
              </a>
            </Button>
            <span className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
              <GitBranch className="size-3.5" />
              {TRACKED_BRANCH}
            </span>
          </div>

          {query.isPending && (
            <p role="status" className="flex items-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              កំពុងអាន commit…
            </p>
          )}
          {query.isError && (
            <div role="alert" className="border-b py-5 text-destructive">
              <p>មិនអាចពិនិត្យ GitHub បានទេ។</p>
              <p className="mt-2 text-xs break-words">{query.error.message}</p>
            </div>
          )}

          {data && (
            <>
              <div role="status" className="border-b py-5">
                <div
                  className={`flex items-start gap-3 ${isCurrent ? "text-green" : needsUpdate ? "text-amber" : "text-muted-foreground"}`}
                >
                  {isCurrent ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                  ) : needsUpdate ? (
                    <Upload className="mt-0.5 size-5 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h2 className="font-semibold">
                      {isCurrent
                        ? "គេហទំព័របានផ្សាយ commit ចុងក្រោយហើយ"
                        : needsUpdate
                          ? `មាន ${data.ahead} commit មិនទាន់ផ្សាយ`
                          : data.status === "diverged"
                            ? "កំណែដែលបានផ្សាយ និង main មិនត្រូវគ្នា"
                            : "មិនទាន់អាចបញ្ជាក់កំណែដែលបានផ្សាយ"}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {needsUpdate
                        ? "ពិនិត្យផ្ទាំងសាកល្បង រួចចុច Publish → Update ក្នុង Lovable។"
                        : isCurrent
                          ? "មិនចាំបាច់ Update សម្រាប់ commit បច្ចុប្បន្នទេ។"
                          : data.status === "diverged"
                            ? "សូមពិនិត្យការភ្ជាប់ branch ក្នុង Lovable មុន Update។"
                            : "សូម Publish / Update ផ្ទាំងតាមដាននេះជាមុន រួចពិនិត្យម្ដងទៀត។"}
                    </p>
                  </div>
                </div>
                <dl className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                  <div className="flex gap-2">
                    <dt>បានផ្សាយ</dt>
                    <dd className="font-mono text-foreground">
                      {data.published?.slice(0, 7) ?? "មិនទាន់ស្គាល់"}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt>main ចុងក្រោយ</dt>
                    <dd className="font-mono text-foreground">
                      {data.commits[0]?.sha.slice(0, 7) ?? "—"}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  ពិនិត្យចុងក្រោយ៖ {dateLabel(data.checkedAt)}
                  {query.isError ? " · ទិន្នន័យចាស់" : ""}
                </p>
              </div>
              {data.commits.length === 0 ? (
                <p className="py-8 text-muted-foreground">មិនទាន់មាន commit នៅ main ទេ។</p>
              ) : (
                <ol className="divide-y">
                  {data.commits.map((commit) => (
                    <li key={commit.sha} className="flex gap-3 py-4">
                      <GitCommitHorizontal className="mt-1 size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <Button
                          asChild
                          variant="link"
                          className="h-auto max-w-full justify-start p-0 text-left font-semibold whitespace-normal break-words text-foreground"
                        >
                          <a href={commit.url} target="_blank" rel="noreferrer">
                            {commit.message.split("\n")[0]}
                            <ExternalLink className="size-3" />
                          </a>
                        </Button>
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span>{commit.author}</span>
                          <code>{commit.sha.slice(0, 7)}</code>
                          {commit.date && (
                            <time dateTime={commit.date}>{dateLabel(commit.date)}</time>
                          )}
                          {commit.attribution === "claude" && (
                            <span className="text-violet">Claude · អ្នករួមកែ</span>
                          )}
                          {commit.sha === data.published && (
                            <span className="text-green">បានផ្សាយ</span>
                          )}
                        </div>
                        {commit.message.includes("\n") && (
                          <details className="mt-2 text-xs text-muted-foreground">
                            <summary className="cursor-pointer">ព័ត៌មានបន្ថែម</summary>
                            <p className="mt-2 leading-relaxed whitespace-pre-wrap break-words">
                              {commit.message}
                            </p>
                          </details>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
