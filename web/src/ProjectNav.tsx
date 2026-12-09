import { useId, useRef, useState } from "react";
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
  const continuingTour =
    new URL(workspaceHref, document.baseURI).searchParams.get("from") ===
    "tour";
  const destinations = [
    ["Overview", "/"],
    ["Interactive experience", "/tour"],
    [
      "Under the hood",
      continuingTour ? "/under-the-hood?from=tour" : "/under-the-hood",
    ],
    ["Full workspace", workspaceHref],
    ["GitHub", "https://github.com/danielbao11/IntentForge"],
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
