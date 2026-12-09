import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import { Introduction, RoomStatus } from "./Introduction";
import { workspaceScope, workspaceUrl } from "./workspaceScope";

const RoomApp = lazy(() => import("./main"));
const UnderTheHood = lazy(() => import("./UnderTheHood"));
const FieldShowcase = lazy(() => import("./FieldShowcase"));
const CollaborationShowcase = lazy(() => import("./CollaborationShowcase"));
const invitation = () =>
  new URLSearchParams(location.hash.slice(1)).has("join");

// Old invitations were issued at /#join=… . Keep their capability in the
// fragment until the room's normal, retryable admission flow consumes it.
if (invitation()) history.replaceState(null, "", "/workspace" + location.hash);

const path = location.pathname.replace(/\/$/, "");
const tour = path === "/tour";
const workspace = path === "/workspace";
const exhibits = {
  "/under-the-hood": { title: "Under the hood", Page: UnderTheHood },
  "/form-evolution": {
    title: "Change the registration form",
    Page: FieldShowcase,
  },
  "/collaboration": {
    title: "Bookings during review",
    Page: CollaborationShowcase,
  },
};
const exhibit = Object.hasOwn(exhibits, path)
  ? exhibits[path as keyof typeof exhibits]
  : null;
const scope = tour ? "tour" : workspaceScope(location.search);
if (tour || workspace)
  document.title = tour
    ? "Interactive demo · IntentForge"
    : "Workshop planning · IntentForge";
if (!workspace || scope !== "workspace")
  window.addEventListener("hashchange", () => {
    if (invitation()) location.replace("/workspace" + location.hash);
  });
if (exhibit) document.title = exhibit.title + " · IntentForge";

createRoot(document.getElementById("root")!).render(
  tour || workspace ? (
    <Suspense
      fallback={<RoomStatus tour={tour} workspaceHref={workspaceUrl(scope)} />}
    >
      <RoomApp tour={tour} scope={scope} />
    </Suspense>
  ) : exhibit ? (
    <Suspense
      fallback={<div role="status">Opening {exhibit.title.toLowerCase()}…</div>}
    >
      <exhibit.Page />
    </Suspense>
  ) : (
    <Introduction />
  ),
);
