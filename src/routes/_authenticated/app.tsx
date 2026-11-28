import { createFileRoute } from "@tanstack/react-router";

import { Workspace } from "@/components/somban/Workspace";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "Somban — Workspace" },
      { name: "description", content: "Chat, task, បន្ទប់ប្រជុំ និង browser របស់ agent AI អ្នក។" },
      { property: "og:title", content: "Somban — Workspace" },
      {
        property: "og:description",
        content: "Chat, task, បន្ទប់ប្រជុំ និង browser របស់ agent AI អ្នក។",
      },
    ],
  }),
  component: AppPage,
});

function AppPage() {
  const { user } = Route.useRouteContext();
  return <Workspace email={user.email ?? ""} />;
}
