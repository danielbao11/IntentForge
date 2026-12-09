import { useId, useRef, useState } from "react";
import { workspaceScope } from "./workspaceScope";
import "./project-nav.css";

export function ProjectNav({
  workspaceHref = "/workspace",
  compact = false,
}: {
  workspaceHref?: string;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const current = location.pathname.replace(/\/$/, "") || "/";
  const scope = workspaceScope(new URL(workspaceHref, document.baseURI).search);
  const destinations = [
    ["Overview", "/"],
    ["Interactive experience", "/tour"],
    ...(current === "/workspace" && scope === "form-evolution"
      ? [["Return to form example", "/form-evolution"]]
      : []),
    ...(current === "/workspace" && scope === "collaboration"
      ? [["Return to collaboration example", "/collaboration"]]
      : []),
    [
      "Under the hood",
      scope === "workspace"
        ? "/under-the-hood"
        : "/under-the-hood?from=" + scope,
    ],
    ["Full workspace", workspaceHref],
    ["GitHub", "https://github.com/danielbao11/IntentForge#readme"],
  ];
  return (
    <nav
      aria-label="Project"
      className={"project-nav" + (compact ? " compact" : "")}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
          toggle.current?.focus();
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        className="project-menu"
        aria-controls={id}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        Menu <span aria-hidden="true">⌄</span>
      </button>
      <div id={id} className="project-links" data-expanded={expanded}>
        {destinations.map(([name, href]) => (
          <a
            key={name}
            href={href}
            aria-current={current === href.split("?")[0] ? "page" : undefined}
          >
            {name}
            {name === "GitHub" && <span aria-hidden="true"> ↗</span>}
          </a>
        ))}
      </div>
    </nav>
  );
}
