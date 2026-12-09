import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import { Introduction, RoomStatus } from "./Introduction";

const RoomApp = lazy(() => import("./main"));
const UnderTheHood = lazy(() => import("./UnderTheHood"));
const invitation = () =>
  new URLSearchParams(location.hash.slice(1)).has("join");

// Old invitations were issued at /#join=… . Keep their capability in the
// fragment until the room's normal, retryable admission flow consumes it.
if (invitation()) history.replaceState(null, "", "/workspace" + location.hash);

const path = location.pathname.replace(/\/$/, "");
const tour = path === "/tour";
const workspace = path === "/workspace";
const engineering = path === "/under-the-hood";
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
if (engineering) document.title = "Under the hood · IntentForge";

createRoot(document.getElementById("root")!).render(
  tour || workspace ? (
    <Suspense fallback={<RoomStatus tour={tour} />}>
      <RoomApp tour={tour} continueTour={continueTour} />
    </Suspense>
  ) : engineering ? (
    <Suspense fallback={<div role="status">Opening engineering overview…</div>}>
      <UnderTheHood />
    </Suspense>
  ) : (
    <Introduction />
  ),
);
