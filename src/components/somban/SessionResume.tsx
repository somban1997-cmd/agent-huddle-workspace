import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, RefreshCw } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { verifyReturningUser } from "@/lib/session-resume";

/** Public sign-in surfaces share one verified recovery check, not a competing auth listener. */
/** `next` is an already-validated local path to return to instead of the workspace. */
export function SessionResume({ children, next }: { children: ReactNode; next?: string }) {
  const navigate = useNavigate();
  const session = useQuery({
    queryKey: ["auth", "returning-user"],
    queryFn: () => verifyReturningUser(() => supabase.auth.getUser()),
    retry: 1,
    retryDelay: 500,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (session.data && !session.isError && !session.isFetching)
      void (next
        ? navigate({ href: next, replace: true })
        : navigate({ to: "/app", replace: true }));
  }, [session.data, session.isError, session.isFetching, navigate, next]);

  if (session.isPending || (session.data && !session.isError)) {
    return (
      <div role="status" className="flex min-h-10 items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> កំពុងបើក account
        របស់អ្នក…
      </div>
    );
  }
  if (session.isError) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm leading-relaxed text-muted-foreground">
          មិនអាចពិនិត្យការចូលបានទេ។ សូមពិនិត្យអ៊ីនធឺណិត រួចសាកម្តងទៀត។
          ការចូលដែលបានរក្សាទុកមិនត្រូវបានលុបទេ។
        </p>
        <Button
          variant="outline"
          disabled={session.isFetching}
          onClick={() => void session.refetch()}
        >
          <RefreshCw
            className={`size-4 ${session.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
          />{" "}
          សាកម្តងទៀត
        </Button>
      </div>
    );
  }
  return children;
}
