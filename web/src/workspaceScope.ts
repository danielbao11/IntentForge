export type RoomScope =
  | "workspace"
  | "tour"
  | "form-evolution"
  | "collaboration";

export function workspaceScope(search: string): RoomScope {
  const from = new URLSearchParams(search).get("from");
  return from === "tour" ||
    from === "form-evolution" ||
    from === "collaboration"
    ? from
    : "workspace";
}

export function workspaceUrl(scope: RoomScope, inspect?: string) {
  const query = new URLSearchParams();
  if (scope !== "workspace") query.set("from", scope);
  if (inspect) query.set("inspect", inspect);
  return "/workspace" + (query.size ? "?" + query.toString() : "");
}
