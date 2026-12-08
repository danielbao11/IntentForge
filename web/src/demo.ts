const player = document.querySelector<HTMLVideoElement>("video")!;
const status = document.querySelector<HTMLElement>("#film-status")!;
const recording = document.querySelector<HTMLDetailsElement>("#recording")!;
const asset = new URL(
  "../../docs/design/review/video/IntentForge-workshop.mp4",
  import.meta.url,
);
let requested = false;

async function prepareWalkthrough() {
  status.textContent = "Loading the recording…";
  player.poster = new URL(
    "../../docs/design/review/workflows/witness-1440x900.png",
    import.meta.url,
  ).href;
  const response = await fetch(asset);
  if (!response.ok) throw Error("Recording download failed.");

  // A local media URL keeps native seeking usable even when the host ignores Range.
  const source = URL.createObjectURL(await response.blob());
  player.src = source;
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) URL.revokeObjectURL(source);
  });
}

function showPlaybackError() {
  status.textContent =
    "Playback is unavailable here. Use Download MP4 to watch the recording.";
}
function updateRecording() {
  if (!recording.open) {
    player.pause();
    return;
  }
  if (requested) return;
  requested = true;
  void prepareWalkthrough().catch(showPlaybackError);
}
function openLinkedRecording() {
  if (location.hash === "#recording") recording.open = true;
}
player.addEventListener("loadedmetadata", () => {
  status.textContent = "English captions available";
});
player.addEventListener("error", showPlaybackError);
recording.addEventListener("toggle", updateRecording);
window.addEventListener("hashchange", openLinkedRecording);
openLinkedRecording();
updateRecording();
