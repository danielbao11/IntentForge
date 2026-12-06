import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
export const paths = {
  book: "M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4z M12 6v14",
  ticket: "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z M15 6v2m0 3v2m0 3v2",
  branch: "M5 4v12a3 3 0 0 0 3 3h11 M5 9h7a4 4 0 0 0 4-4V3",
  share:
    "M16 8l-8 4 8 4 M19 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M8 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0 M19 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  plus: "M12 4v16 M4 12h16",
  check: "m4 12 5 5L20 6",
  close: "m5 5 14 14 M19 5 5 19",
  history: "M3 10a9 9 0 1 1 2 8M3 4v6h6m3-4v6l4 2",
  page: "M5 3h9l5 5v13H5z M14 3v5h5 M8 12h8m-8 4h5",
  expand: "M4 9V4h5 M15 4h5v5 M20 15v5h-5 M9 20H4v-5",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.1 M3 12h.1 M3 18h.1",
  quote: "M10 5H4v7h4l-3 6 M21 5h-6v7h4l-3 6",
  info: "M12 8v.1 M12 11v6 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  chev: "m9 5 7 7-7 7",
  clip: "M8 3h8v4H8z M7 5H5v16h14V5h-2",
  download: "M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5",
  people:
    "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-2a6 6 0 0 1 12 0v2 M16 5a3.5 3.5 0 0 1 0 7m1 3a5 5 0 0 1 5 5",
  chat: "M3 4h18v12H9l-6 5z",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3",
  sliders: "M3 6h6m5 0h7 M3 18h10m5 0h3 M9 3v6m5 6v6",
  folder: "M3 7V4h7l2 3h9v13H3z",
  link: "m10 14 4-4 M7 15l-1 1a3 3 0 1 1-4-4l5-5a3 3 0 0 1 4 0 M13 17a3 3 0 0 0 4 0l5-5a3 3 0 1 0-4-4l-1 1",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  flag: "M5 21V3h14l-3 4 3 4H5",
  alert: "M12 3 2 21h20z M12 9v5m0 3v.1",
} as const;
export function Icon({
  name,
  size = 16,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <svg
        aria-hidden="true"
        viewBox="0 0 28 28"
        width="27"
        height="27"
        fill="none"
      >
        <rect width="28" height="28" rx="6" fill="#244F79" />
        <path
          d="M7 7v12m5-12v5c0 3 2 4 5 4h4M7 12c0 6 3 9 10 9"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="square"
        />
      </svg>
      IntentForge
    </span>
  );
}
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    const prior = document.activeElement as HTMLElement;
    d?.showModal();
    const initial =
      d?.querySelector<HTMLElement>("[data-dialog-focus]") ??
      d?.querySelector<HTMLElement>("header h2");
    initial?.focus({ preventScroll: true });
    return () => {
      d?.close();
      if (prior?.isConnected) prior.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "dialog wide" : "dialog"}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const bounds = ref.current.getBoundingClientRect();
          if (
            e.clientX < bounds.left ||
            e.clientX > bounds.right ||
            e.clientY < bounds.top ||
            e.clientY > bounds.bottom
          )
            onClose();
        }
      }}
    >
      <header>
        <h2 id={id} tabIndex={-1}>
          {title}
        </h2>
        <button
          className="icon-btn"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
export function Status({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "good" | "warn" | "neutral" | "bad";
}) {
  return (
    <span className={"status " + tone}>
      <span aria-hidden="true" />
      {children}
    </span>
  );
}
export function Notice({
  children,
  bad = false,
}: {
  children: ReactNode;
  bad?: boolean;
}) {
  return (
    <div
      role={bad ? "alert" : "status"}
      className={"notice " + (bad ? "warn" : "")}
    >
      <Icon name={bad ? "alert" : "info"} />
      <span>{children}</span>
    </div>
  );
}
export function download(name: string, data: object) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
