import { AGENT_COLORS } from "./data";

/** Round badge with the agent's initials, as in Rex Desk; a green dot marks an agent at work. */
export function Avatar({
  name,
  color,
  size = 32,
  working,
}: {
  name: string;
  color?: string | undefined;
  size?: number;
  working?: boolean | undefined;
}) {
  const initials =
    name
      .replace(/[^\p{L}\p{N}]/gu, "")
      .slice(0, 2)
      .toUpperCase() || "?";
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center rounded-full font-semibold text-primary-foreground ${AGENT_COLORS[color ?? ""] ?? "bg-muted-foreground"}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {initials}
      {working !== undefined && (
        <span
          className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-panel ${working ? "animate-pulse bg-primary" : "bg-green"}`}
        />
      )}
    </span>
  );
}
