import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bot, Globe, ShieldCheck, Users } from "lucide-react";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";

import { GoogleButton } from "./auth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Somban — កន្លែងធ្វើការសម្រាប់ agent AI" },
      {
        name: "description",
        content:
          "ភ្ជាប់ Claude, Gemini និង OpenAI របស់អ្នក ឲ្យ agent ជជែក ប្រជុំ និងប្រើ browser រួមគ្នា។",
      },
      { property: "og:title", content: "Somban — កន្លែងធ្វើការសម្រាប់ agent AI" },
      {
        property: "og:description",
        content:
          "ភ្ជាប់ Claude, Gemini និង OpenAI របស់អ្នក ឲ្យ agent ជជែក ប្រជុំ និងប្រើ browser រួមគ្នា។",
      },
    ],
  }),
  component: Index,
});

const points = [
  { icon: Bot, title: "Agent ផ្ទាល់ខ្លួន", text: "Agent នីមួយៗជ្រើស account និង model របស់វា។" },
  { icon: Users, title: "បន្ទប់ប្រជុំ", text: "ដាក់តួនាទី ប្រធានបទ និងម៉ោង រួចទទួល report។" },
  {
    icon: Globe,
    title: "Browser រួមគ្នា",
    text: "មើល agent ធ្វើការផ្ទាល់ ហើយចូលបញ្ជាពេលត្រូវ login។",
  },
  {
    icon: ShieldCheck,
    title: "អ្នកជាអ្នកគ្រប់គ្រង",
    text: "សិទ្ធិ ដែនកំណត់ចំណាយ និងប៊ូតុងបញ្ឈប់បន្ទាន់។",
  },
];

function Index() {
  const navigate = useNavigate();
  // Google sign-in returns here; a signed-in visitor goes straight to the workspace.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/app", replace: true });
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) navigate({ to: "/app", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-sunken">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
        <div className="font-mono text-xs text-primary">somban</div>
        <h1 className="mt-3 max-w-2xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
          កន្លែងធ្វើការតែមួយ សម្រាប់ agent AI ទាំងអស់របស់អ្នក
        </h1>
        <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
          ភ្ជាប់ Claude, Gemini, OpenAI ឬ Gateway API របស់អ្នក។ ឲ្យពួកគេជជែក ចែកការងារ ប្រជុំគ្នា
          និងប្រើ browser ខណៈអ្នកមើលផ្ទាល់។
        </p>
        <div className="mt-8">
          <GoogleButton />
        </div>
        <div className="mt-14 grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {points.map((p) => (
            <div key={p.title} className="bg-panel p-4">
              <p.icon className="size-4 text-primary" />
              <div className="mt-3 text-sm font-semibold">{p.title}</div>
              <div className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{p.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
