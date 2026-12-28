import { useRouter } from "next/router";
import { Button } from "@/shared/ui/button";
import { ApiHttpError } from "@/app/services/base/api-http-error";

/** "missing": deleted, or a test of another student. "failed" can work on a second try. */
export type TestLoadFailure = "missing" | "failed";

export function testLoadFailure(err: unknown): TestLoadFailure {
  return ApiHttpError.is(err) && [403, 404].includes(err.status) ? "missing" : "failed";
}

export function TestLoadError({
  failure,
  title,
  onRetry,
}: {
  failure: TestLoadFailure;
  /** Heading when loading failed. */
  title: string;
  onRetry: () => void;
}) {
  const router = useRouter();
  const missing = failure === "missing";
  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-[color:var(--app-text)]">
        {missing ? "Test not found" : title}
      </h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400" role="alert">
        {missing
          ? "It may have been deleted, or the link is wrong."
          : "Your answers are saved. Check your connection and try again."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {!missing && <Button onClick={onRetry}>Try again</Button>}
        <Button variant={missing ? "default" : "outline"} onClick={() => router.push("/previous-tests")}>
          Back to Previous Tests
        </Button>
      </div>
    </div>
  );
}

export function EmptyTestNotice() {
  const router = useRouter();
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-10 text-center shadow-sm dark:border-white/10 dark:bg-white/5">
      <p className="font-medium text-[color:var(--app-text)]">This test has no questions</p>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        It was closed before its questions were saved. You can delete it from Previous Tests.
      </p>
      <Button size="sm" className="mt-4" onClick={() => router.push("/test-creation/study-create")}>
        Create a test
      </Button>
    </div>
  );
}
