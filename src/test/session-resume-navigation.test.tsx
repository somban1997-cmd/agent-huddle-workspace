import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { navigate, getUser } = vi.hoisted(() => ({ navigate: vi.fn(), getUser: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser } } }));

import { SessionResume } from "@/components/somban/SessionResume";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("does not redirect with cached identity when current verification fails", async () => {
  const client = new QueryClient();
  client.setQueryData(["auth", "returning-user"], { id: "cached-user" });
  getUser.mockResolvedValue({ data: { user: null }, error: { status: 503 } });
  render(
    <QueryClientProvider client={client}>
      <SessionResume>{null}</SessionResume>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(client.getQueryState(["auth", "returning-user"])?.status).toBe("error"),
  );
  expect(navigate).not.toHaveBeenCalled();
  client.clear();
});
