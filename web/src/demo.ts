const player = document.querySelector<HTMLVideoElement>("video")!;
const status = document.querySelector<HTMLElement>("#film-status")!;
const asset = new URL(
  "../../docs/design/review/video/IntentForge-workshop.mp4",
  import.meta.url,
);

async function prepareWalkthrough() {
  status.textContent = "Loading the walkthrough…";
  const response = await fetch(asset);
  if (!response.ok) throw Error("Walkthrough download failed.");

  // The static host can return the whole film to a byte-range request.
  // A local media URL lets native controls seek within this single download.
  const source = URL.createObjectURL(await response.blob());
  player.src = source;
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) URL.revokeObjectURL(source);
  });
}

function showPlaybackError() {
  status.textContent = "The walkthrough could not play. Use Download MP4.";
}
player.addEventListener("loadedmetadata", () => {
  status.textContent = "1 min 33 sec · Captioned · Recorded in v1.1.2";
});
player.addEventListener("error", showPlaybackError);
void prepareWalkthrough().catch(showPlaybackError);
