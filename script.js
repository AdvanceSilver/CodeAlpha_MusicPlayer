
const audio = document.getElementById("audio");

const songTitle = document.getElementById("songTitle");
const songArtist = document.getElementById("songArtist");
const trackNumber = document.getElementById("trackNumber");

const coverImage = document.getElementById("coverImage");
const coverPlaceholder = document.getElementById("coverPlaceholder");

const playButton = document.getElementById("playButton");
const previousButton = document.getElementById("previousButton");
const nextButton = document.getElementById("nextButton");

const progress = document.getElementById("progress");
const currentTimeText = document.getElementById("currentTime");
const durationText = document.getElementById("duration");

const volume = document.getElementById("volume");
const playlist = document.getElementById("playlist");
const playerMessage = document.getElementById("playerMessage");
const songCount = document.getElementById("songCount");

const addButton = document.getElementById("addButton");
const fileInput = document.getElementById("fileInput");

const playlistButton = document.getElementById("playlistButton");
const backButton = document.getElementById("backButton");

const playerPage = document.getElementById("playerPage");
const playlistPage = document.getElementById("playlistPage");

let songs = [];
let currentSongIndex = -1;
let isPlaying = false;
let database;

// Open the browser's song database.
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("MusicPlayerDatabase", 1);

    request.onupgradeneeded = function(event) {
      const db = event.target.result;

      if (!db.objectStoreNames.contains("songs")) {
        db.createObjectStore("songs", {
          keyPath: "id"
        });
      }
    };

    request.onsuccess = function(event) {
      resolve(event.target.result);
    };

    request.onerror = function() {
      reject(request.error);
    };
  });
}

// Save one song permanently in IndexedDB.
function saveSong(song) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("songs", "readwrite");
    const store = transaction.objectStore("songs");

    store.put({
      id: song.id,
      title: song.title,
      artist: song.artist,
      artwork: song.artwork,
      blob: song.blob,
      duration: song.duration
    });

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

// Get all saved songs.
function getSavedSongs() {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("songs", "readonly");
    const request = transaction.objectStore("songs").getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

// Restore songs after refreshing the page.
async function restoreSongs() {
  try {
    database = await openDatabase();

    const savedSongs = await getSavedSongs();

    songs = savedSongs.map(song => ({
      ...song,
      url: URL.createObjectURL(song.blob)
    }));

    createPlaylist();

    if (songs.length > 0) {
      const savedId = localStorage.getItem("lastSelectedSong");

      let savedIndex = songs.findIndex(song => song.id === savedId);

      if (savedIndex === -1) {
        savedIndex = 0;
      }

      loadSong(savedIndex);

      playerMessage.textContent = "";
    }

  } catch (error) {
    console.error("Could not restore songs:", error);

    playerMessage.textContent =
      "Could not access saved music. Please check browser storage settings.";
  }
}

// Switch between pages.
function showPage(page) {
  playerPage.classList.remove("active");
  playlistPage.classList.remove("active");

  page.classList.add("active");

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

playlistButton.addEventListener("click", () => {
  showPage(playlistPage);
});

backButton.addEventListener("click", () => {
  showPage(playerPage);
});

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);

  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

// Convert embedded artwork into an image.
function pictureToDataURL(picture) {
  if (!picture || !picture.data) return "";

  try {
    const bytes = new Uint8Array(picture.data);
    let binary = "";

    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }

    return `data:${picture.format || "image/jpeg"};base64,${btoa(binary)}`;
  } catch (error) {
    console.error("Artwork conversion failed:", error);
    return "";
  }
}

// Read song information from MP3 metadata.
function readSongMetadata(file) {
  return new Promise(resolve => {
    const fallbackTitle = file.name.replace(/\.[^/.]+$/, "");

    const song = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: fallbackTitle,
      artist: "Unknown Artist",
      artwork: "",
      blob: file,
      duration: 0,
      url: URL.createObjectURL(file)
    };

    if (!window.jsmediatags) {
      resolve(song);
      return;
    }

    window.jsmediatags.read(file, {
      onSuccess: function(result) {
        const tags = result.tags || {};

        if (tags.title) {
          song.title = String(tags.title);
        }

        if (tags.artist) {
          song.artist = String(tags.artist);
        }

        if (tags.picture) {
          song.artwork = pictureToDataURL(tags.picture);
        }

        resolve(song);
      },

      onError: function(error) {
        console.warn("Could not read song metadata:", error);
        resolve(song);
      }
    });
  });
}

// Add and save selected songs.
async function addSongs(files) {
  const audioFiles = Array.from(files).filter(file =>
    file.type.startsWith("audio/") ||
    /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name)
  );

  if (!audioFiles.length) {
    playerMessage.textContent = "Please select audio files.";
    return;
  }

  addButton.disabled = true;
  addButton.textContent = "Adding...";

  const firstNewIndex = songs.length;

  try {
    const newSongs = await Promise.all(
      audioFiles.map(file => readSongMetadata(file))
    );

    for (const song of newSongs) {
      await saveSong(song);
    }

    songs.push(...newSongs);

    createPlaylist();

    if (currentSongIndex === -1 && songs.length > 0) {
      loadSong(firstNewIndex);
    }

    playerMessage.textContent =
      `${newSongs.length} song(s) saved successfully.`;

  } catch (error) {
    console.error("Song saving failed:", error);

    playerMessage.textContent =
      "Could not save songs. Check browser storage space and permissions.";
  }

  addButton.disabled = false;
  addButton.textContent = "+ Add Songs";
  fileInput.value = "";
}

// Create playlist.
function createPlaylist() {
  playlist.innerHTML = "";

  songCount.textContent = `${songs.length} songs`;

  if (!songs.length) {
    playlist.innerHTML =
      '<p class="empty-message">No songs added yet.</p>';
    return;
  }

  songs.forEach((song, index) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "playlist-item";

    const thumb = document.createElement("span");
    thumb.className = "playlist-thumb";

    if (song.artwork) {
      const image = document.createElement("img");
      image.src = song.artwork;
      image.alt = "";
      thumb.appendChild(image);
    } else {
      thumb.textContent = "♫";
    }

    const info = document.createElement("span");
    info.className = "playlist-info";

    const title = document.createElement("strong");
    title.textContent = song.title;

    const artist = document.createElement("span");
    artist.textContent = song.artist;

    info.append(title, artist);

    const duration = document.createElement("span");
    duration.className = "playlist-duration";
    duration.textContent = song.duration
      ? formatTime(song.duration)
      : "—:—";

    item.append(thumb, info, duration);

    item.addEventListener("click", () => {
      loadSong(index);
      showPage(playerPage);
      playSong();
    });

    playlist.appendChild(item);
  });

  updateActivePlaylist();
}

function updateActivePlaylist() {
  const items = playlist.querySelectorAll(".playlist-item");

  items.forEach((item, index) => {
    const active = index === currentSongIndex;

    item.classList.toggle("active", active);
    item.setAttribute("aria-current", active ? "true" : "false");
  });
}

// Load a song.
function loadSong(index) {
  if (!songs.length) return;

  currentSongIndex = (index + songs.length) % songs.length;

  const song = songs[currentSongIndex];

  audio.pause();
  audio.src = song.url;
  audio.load();

  localStorage.setItem("lastSelectedSong", song.id);

  songTitle.textContent = song.title;
  songArtist.textContent = song.artist;

  trackNumber.textContent =
    `${String(currentSongIndex + 1).padStart(2, "0")} / ${String(songs.length).padStart(2, "0")}`;

  progress.value = 0;
  currentTimeText.textContent = "0:00";
  durationText.textContent = "0:00";

  if (song.artwork) {
    coverImage.src = song.artwork;
    coverImage.classList.add("visible");
    coverPlaceholder.classList.add("hidden");
  } else {
    coverImage.removeAttribute("src");
    coverImage.classList.remove("visible");
    coverPlaceholder.classList.remove("hidden");
  }

  isPlaying = false;

  playButton.textContent = "▶";
  playButton.disabled = false;
  playButton.setAttribute("aria-label", "Play");

  updateActivePlaylist();
}

async function playSong() {
  if (currentSongIndex === -1) return;

  try {
    await audio.play();

    isPlaying = true;
    playButton.textContent = "Ⅱ";
    playButton.setAttribute("aria-label", "Pause");

    playerMessage.textContent = "";

  } catch (error) {
    isPlaying = false;
    playButton.textContent = "▶";

    playerMessage.textContent = "Unable to play this song.";
  }
}

function pauseSong() {
  audio.pause();

  isPlaying = false;
  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Play");
}

function togglePlay() {
  if (isPlaying) {
    pauseSong();
  } else {
    playSong();
  }
}

function nextSong() {
  if (!songs.length) return;

  loadSong(currentSongIndex + 1);
  playSong();
}

function previousSong() {
  if (!songs.length) return;

  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  loadSong(currentSongIndex - 1);
  playSong();
}

// Button events.
addButton.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  addSongs(fileInput.files);
});

playButton.addEventListener("click", togglePlay);
nextButton.addEventListener("click", nextSong);
previousButton.addEventListener("click", previousSong);

// Audio events.
audio.addEventListener("loadedmetadata", () => {
  durationText.textContent = formatTime(audio.duration);

  if (currentSongIndex !== -1) {
    songs[currentSongIndex].duration = audio.duration;

    const activeItem = playlist.querySelectorAll(".playlist-item")[
      currentSongIndex
    ];

    if (activeItem) {
      activeItem.querySelector(".playlist-duration").textContent =
        formatTime(audio.duration);
    }

    saveSong(songs[currentSongIndex]).catch(console.error);
  }
});

audio.addEventListener("timeupdate", () => {
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;

  progress.value = (audio.currentTime / audio.duration) * 100;

  currentTimeText.textContent = formatTime(audio.currentTime);
});

progress.addEventListener("input", () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    audio.currentTime = (progress.value / 100) * audio.duration;
  }
});

volume.addEventListener("input", () => {
  audio.volume = Number(volume.value);
});

audio.addEventListener("ended", nextSong);

audio.addEventListener("error", () => {
  isPlaying = false;
  playButton.textContent = "▶";
  playerMessage.textContent = "Unable to load this song.";
});

document.addEventListener("keydown", event => {
  if (
    event.code === "Space" &&
    !["INPUT", "BUTTON"].includes(document.activeElement.tagName)
  ) {
    event.preventDefault();
    togglePlay();
  }
});

audio.volume = Number(volume.value);

// Restore saved music when the page opens.
restoreSongs();
