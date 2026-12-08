import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import { Introduction } from "./Introduction";

const RoomApp = lazy(() => import("./main"));
const invitation = () =>
  new URLSearchParams(location.hash.slice(1)).has("join");

// Old invitations were issued at /#join=… . Keep their capability in the
// fragment until the room's normal, retryable admission flow consumes it.
if (invitation()) history.replaceState(null, "", "/workspace" + location.hash);

const path = location.pathname.replace(/\/$/, "");
const tour = path === "/tour";
const workspace = path === "/workspace";
const continueTour =
  workspace && new URLSearchParams(location.search).get("from") === "tour";
if (tour || workspace)
  document.title = tour
    ? "Interactive demo · IntentForge"
    : "Workshop planning · IntentForge";
if (!workspace || continueTour)
  window.addEventListener("hashchange", () => {
    if (invitation()) location.replace("/workspace" + location.hash);
  });

createRoot(document.getElementById("root")!).render(
  tour || workspace ? (
    <Suspense
      fallback={
        <main aria-busy="true">
          <p>Opening your workshop…</p>
        </main>
      }
    >
      <RoomApp tour={tour} continueTour={continueTour} />
    </Suspense>
  ) : (
    <Introduction />
  ),
);
