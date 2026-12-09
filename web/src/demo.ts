import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { ProjectNav } from "./ProjectNav";

const nav = document.getElementById("film-navigation");
if (nav) createRoot(nav).render(createElement(ProjectNav));
const film = document.querySelector<HTMLVideoElement>("#product-film")!;
const playButton = document.querySelector<HTMLButtonElement>("#film-play")!;
const frame = document.querySelector<HTMLElement>(".film-frame")!;
const inlineCaption = document.getElementById("inline-caption")!;
film.controls = false;
playButton.hidden = false;
const filmStatus = document.getElementById("film-status")!;
const download = document.querySelector<HTMLAnchorElement>("#film-download")!;
const downloadFallback = download.href;
download.href = new URL(
  "../../docs/demo/intentforge-review.mp4",
  import.meta.url,
).href;

function localMedia(blob: Blob) {
  const src = URL.createObjectURL(blob);
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) URL.revokeObjectURL(src);
  });
  return src;
}

async function loadFilm() {
  filmStatus.textContent = "Loading the film…";
  const asset = new URL(
    "../../docs/demo/intentforge-review-player.mp4",
    import.meta.url,
  );
  // A few static hosts ignore Range. Keep that response for seekable local playback.
  const response = await fetch(asset, { headers: { Range: "bytes=0-0" } });
  if (
    response.status === 206 &&
    /^bytes 0-0\/\d+$/.test(response.headers.get("Content-Range") ?? "")
  ) {
    await response.body?.cancel();
    film.src = asset.href;
  } else if (response.status === 200) {
    film.src = localMedia(await response.blob());
  } else {
    throw Error("Film download failed");
  }
}
function showFilmError() {
  playButton.hidden = true;
  film.controls = true;
  filmStatus.textContent =
    "The player couldn’t load the film. Use Download captioned MP4 for the GitHub copy.";
  download.href = downloadFallback;
}
film.addEventListener("error", showFilmError);
film.addEventListener("loadedmetadata", () => {
  filmStatus.textContent = "";
  playButton.disabled = false;
});
playButton.addEventListener("click", () => {
  frame.classList.add("inline-playback");
  film.controls = true;
  playButton.hidden = true;
  film.focus({ preventScroll: true });
  void film.play().catch(() => {
    if (!film.error)
      filmStatus.textContent =
        "Press Play in the video controls to start the film.";
  });
});
film.addEventListener("playing", () => {
  filmStatus.textContent = "";
});
void loadFilm().catch(showFilmError);

const transcript = document.querySelector<HTMLDetailsElement>("#transcript")!;
const transcriptText = document.getElementById("transcript-text")!;
const narration = document.querySelector<HTMLTrackElement>("#narration")!;

// Inline browser captions often float above their reserved strip to avoid native
// controls. Render the selected track in that strip and keep the native CC menu.
let displayedCue: VTTCue | undefined;
function showActiveCaption() {
  const track = narration.track;
  const time = film.currentTime;
  // A browser can retain an expired entry in activeCues across a cue boundary.
  const cues = track.mode === "showing" ? track.cues : null;
  const current = cues
    ? (Array.from(cues) as VTTCue[]).findLast(
        (cue) => cue.startTime <= time && time < cue.endTime,
      )
    : undefined;
  if (current === displayedCue) return;
  displayedCue = current;
  inlineCaption.textContent = current?.getCueAsHTML().textContent ?? "";
}
narration.track.addEventListener("cuechange", showActiveCaption);
narration.addEventListener("load", showActiveCaption);
film.textTracks.addEventListener("change", showActiveCaption);
film.addEventListener("timeupdate", showActiveCaption);
film.addEventListener("seeked", showActiveCaption);

function useInlineLayout(enabled: boolean) {
  frame.classList.toggle("inline-playback", enabled && playButton.hidden);
}
document.addEventListener("fullscreenchange", () =>
  useInlineLayout(!document.fullscreenElement),
);
film.addEventListener("webkitbeginfullscreen", () => useInlineLayout(false));
film.addEventListener("webkitendfullscreen", () => useInlineLayout(true));
film.addEventListener("enterpictureinpicture", () => useInlineLayout(false));
film.addEventListener("leavepictureinpicture", () => useInlineLayout(true));

function readTranscript() {
  if (!transcript.open || transcriptText.hasChildNodes()) return;
  // Request the native cue list without turning captions back on for the viewer.
  if (narration.track.mode === "disabled") narration.track.mode = "hidden";
  const cues = narration.track.cues;
  if (!cues?.length) return;
  let paragraph = "";
  for (const cue of Array.from(cues) as VTTCue[]) {
    const words = cue.getCueAsHTML().textContent?.trim().replace(/\s+/g, " ");
    if (!words) continue;
    paragraph += (paragraph ? " " : "") + words;
    if (paragraph.length >= 150 && /[.!?][”"']?$/.test(paragraph)) {
      appendParagraph(paragraph);
      paragraph = "";
    }
  }
  if (paragraph) appendParagraph(paragraph);
}
function appendParagraph(words: string) {
  const p = document.createElement("p");
  p.textContent = words;
  transcriptText.appendChild(p);
}
transcript.addEventListener("toggle", readTranscript);
narration.addEventListener("load", readTranscript);

const archive = document.querySelector<HTMLDetailsElement>("#recording")!;
const archiveFilm = document.querySelector<HTMLVideoElement>("#archive-film")!;
const archiveStatus = document.getElementById("archive-status")!;
const archiveAsset = new URL(
  "../../docs/design/review/video/IntentForge-workshop.mp4",
  import.meta.url,
);
let archiveRequested = false;

async function loadArchive() {
  archiveStatus.textContent = "Loading the earlier recording…";
  archiveFilm.poster = new URL(
    "../../docs/design/review/workflows/witness-1440x900.png",
    import.meta.url,
  ).href;
  const response = await fetch(archiveAsset);
  if (!response.ok) throw Error("Archive download failed");
  // A local media URL preserves seeking on hosts that send the whole older MP4.
  archiveFilm.src = localMedia(await response.blob());
  archiveFilm.preload = "metadata";
}
function showArchiveError() {
  archiveStatus.textContent =
    "The earlier recording couldn’t load. Use Download earlier MP4 for the release copy.";
}
function updateArchive() {
  if (!archive.open) {
    archiveFilm.pause();
  } else if (!archiveRequested) {
    archiveRequested = true;
    void loadArchive().catch(showArchiveError);
  }
}
function activateFragment() {
  if (["#recording", "#earlier-workspace"].includes(location.hash)) {
    archive.open = true;
    archive.scrollIntoView();
  } else if (location.hash === "#transcript") {
    transcript.open = true;
  }
}
film.addEventListener("play", () => archiveFilm.pause());
archiveFilm.addEventListener("play", () => film.pause());
archiveFilm.addEventListener("error", showArchiveError);
archiveFilm.addEventListener("loadedmetadata", () => {
  archiveStatus.textContent = "";
});
archive.addEventListener("toggle", updateArchive);
window.addEventListener("hashchange", activateFragment);
activateFragment();
updateArchive();
