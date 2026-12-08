/* Original Director projector loader for this specific Final Drive archive.
 * Everything is processed locally in the browser. No game file is uploaded. */
(() => {
  "use strict";

  const text = new TextEncoder();
  const decode = new TextDecoder("utf-8");
  const MAGIC = {
    zip: 0x04034b50,
    central: 0x02014b50,
    eocd: 0x06054b50
  };

  const state = {
    file: null,
    movieBytes: null,
    movieUrl: null,
    mode: "remastered",
    runtimeReady: false,
    audioMuted: true,
    audioContext: null,
    audioResume: null,
    audioSuspend: null,
    audioGuardInstalled: false,
    movieDelivered: false
  };

  const $ = id => document.getElementById(id);
  const input = $("sourceFile");
  const launch = $("launchGame");
  const fileName = $("fileName");
  const status = $("loaderStatus");
  const gameStatus = $("gameStatus");
  const error = $("loaderError");
  const chooser = $("editionChooser");
  const gameShell = $("gameShell");
  const gameHost = $("gameHost");
  const menu = $("menu");
  const exitButton = $("exitGame");
  const fullscreenButton = $("fullscreenGame");
  const audioButton = $("audioToggle");

  function setStatus(message) {
    status.textContent = message;
  }

  function setGameStatus(message) {
    if (gameStatus) gameStatus.textContent = message;
  }

  function showError(message) {
    error.hidden = false;
    error.textContent = message;
  }

  function clearError() {
    error.hidden = true;
    error.textContent = "";
  }

  function updateAudioButton() {
    if (!audioButton) return;
    audioButton.textContent = state.audioMuted ? "SOUND OFF" : "MUTE SOUND";
    audioButton.setAttribute("aria-pressed", String(!state.audioMuted));
    audioButton.setAttribute("aria-label", state.audioMuted ? "Enable original game audio" : "Mute original game audio");
  }

  function setAudioMuted(muted) {
    state.audioMuted = !!muted;
    const action = state.audioMuted ? state.audioSuspend : state.audioResume;
    if (action) {
      try {
        Promise.resolve(action()).catch(error => console.warn("Audio state change failed:", error));
      } catch (error) {
        console.warn("Audio state change failed:", error);
      }
    }
    updateAudioButton();
  }

  function installAudioGuard() {
    if (state.audioGuardInstalled) return;
    const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
    if (typeof NativeAudioContext !== "function") return;

    const GuardedAudioContext = new Proxy(NativeAudioContext, {
      construct(target, args) {
        const context = Reflect.construct(target, args, target);
        if (!state.audioContext) {
          const nativeResume = context.resume.bind(context);
          const nativeSuspend = context.suspend.bind(context);
          state.audioContext = context;
          state.audioResume = nativeResume;
          state.audioSuspend = nativeSuspend;

          // DirPlayer creates its WebAudio context after its own "Click to Play"
          // gesture. Keep that context suspended until the user enables sound.
          try {
            Object.defineProperty(context, "resume", {
              configurable: true,
              value: () => state.audioMuted ? Promise.resolve() : nativeResume()
            });
          } catch (error) {
            console.warn("Could not guard the audio context:", error);
          }
          if (state.audioMuted) nativeSuspend().catch(error => console.warn("Could not mute audio:", error));
          updateAudioButton();
        }
        return context;
      }
    });

    try {
      window.AudioContext = GuardedAudioContext;
      if ("webkitAudioContext" in window) window.webkitAudioContext = GuardedAudioContext;
      state.audioGuardInstalled = true;
    } catch (error) {
      console.warn("Could not install the safe audio default:", error);
    }
  }

  function findSequence(bytes, signature, start = 0, end = bytes.length) {
    outer:
    for (let i = start; i <= end - signature.length; i++) {
      for (let j = 0; j < signature.length; j++) {
        if (bytes[i + j] !== signature[j]) continue outer;
      }
      return i;
    }
    return -1;
  }

  function ascii(textValue) {
    return text.encode(textValue);
  }

  function writeU32LE(target, offset, value) {
    new DataView(target.buffer, target.byteOffset, target.byteLength)
      .setUint32(offset, value >>> 0, true);
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("This browser cannot decompress ZIP entries. Use Chrome 112 or newer.");
    }
    let stream;
    try {
      stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    } catch (e) {
      throw new Error("This browser does not support raw DEFLATE ZIP entries.");
    }
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZipEntry(zipBytes, acceptedExtensions) {
    const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
    const minSearch = Math.max(0, zipBytes.length - 65557);
    let eocd = -1;

    for (let i = zipBytes.length - 22; i >= minSearch; i--) {
      if (i + 4 <= zipBytes.length && view.getUint32(i, true) === MAGIC.eocd) {
        eocd = i;
        break;
      }
    }

    if (eocd < 0) throw new Error("The ZIP directory is damaged or incomplete.");

    const entryCount = view.getUint16(eocd + 10, true);
    const directoryOffset = view.getUint32(eocd + 16, true);
    let cursor = directoryOffset;
    let selected = null;

    for (let i = 0; i < entryCount; i++) {
      if (cursor + 46 > zipBytes.length || view.getUint32(cursor, true) !== MAGIC.central) {
        throw new Error("Invalid ZIP central directory.");
      }

      const flags = view.getUint16(cursor + 8, true);
      const method = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const uncompressedSize = view.getUint32(cursor + 24, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const nameBytes = zipBytes.subarray(cursor + 46, cursor + 46 + nameLength);
      const name = decode.decode(nameBytes);
      const lower = name.toLowerCase();

      if (!name.endsWith("/") && acceptedExtensions.some(ext => lower.endsWith(ext))) {
        selected = { name, flags, method, compressedSize, uncompressedSize, localOffset };
        break;
      }

      cursor += 46 + nameLength + extraLength + commentLength;
    }

    if (!selected) {
      throw new Error("The ZIP contains no EXE, DXR, DIR or DCR file.");
    }

    if (selected.flags & 1) {
      throw new Error("The selected ZIP entry is encrypted and cannot be opened by this page.");
    }

    const local = selected.localOffset;
    if (local + 30 > zipBytes.length || view.getUint32(local, true) !== MAGIC.zip) {
      throw new Error("Invalid local ZIP entry header.");
    }

    const localNameLength = view.getUint16(local + 26, true);
    const localExtraLength = view.getUint16(local + 28, true);
    const dataStart = local + 30 + localNameLength + localExtraLength;
    const compressed = zipBytes.subarray(dataStart, dataStart + selected.compressedSize);

    let bytes;
    if (selected.method === 0) {
      bytes = compressed.slice();
    } else if (selected.method === 8) {
      bytes = await inflateRaw(compressed);
    } else {
      throw new Error("Unsupported ZIP compression method: " + selected.method);
    }

    if (selected.uncompressedSize && bytes.length !== selected.uncompressedSize) {
      throw new Error("The extracted ZIP entry has an unexpected size.");
    }

    return { name: selected.name, bytes };
  }

  function extractDirectorMovieFromProjector(exeBytes) {
    // Parse the Director projector's embedded resource map. Do not synthesize
    // a movie header: the projector contains a complete embedded XFIR/RIFX movie.
    if (exeBytes.length < 128 || exeBytes[0] !== 0x4d || exeBytes[1] !== 0x5a) {
      throw new Error("The selected file is not a Windows projector EXE.");
    }

    const findProjectorMovie = () => {
      for (let i = 0; i <= exeBytes.length - 12; i++) {
        const sig = exeBytes[i] === 0x58 && exeBytes[i + 1] === 0x46 &&
          exeBytes[i + 2] === 0x49 && exeBytes[i + 3] === 0x52;
        const app = exeBytes[i + 8] === 0x4c && exeBytes[i + 9] === 0x50 &&
          exeBytes[i + 10] === 0x50 && exeBytes[i + 11] === 0x41;
        if (sig && app) return i;
      }
      throw new Error("The Director projector's embedded XFIR/LPPA resource map was not found.");
    };

    const projectorOffset = findProjectorMovie();
    const data = exeBytes.subarray(projectorOffset);
    const little = data[0] === 0x58; // XFIR stores chunk tags and numbers little-endian.
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

    const need = (offset, length, label) => {
      if (offset < 0 || length < 0 || offset + length > data.length) {
        throw new Error("The projector resource map is truncated while reading " + label + ".");
      }
    };
    const u16 = (offset, endian = little) => {
      need(offset, 2, "a 16-bit value");
      return view.getUint16(offset, endian);
    };
    const u32 = (offset, endian = little) => {
      need(offset, 4, "a 32-bit value");
      return view.getUint32(offset, endian);
    };
    const tag = (offset) => {
      need(offset, 4, "a chunk tag");
      let value = String.fromCharCode(...data.subarray(offset, offset + 4));
      return little ? value.split("").reverse().join("") : value;
    };
    const write32 = (offset, value) => {
      need(offset, 4, "a map offset");
      view.setUint32(offset, value >>> 0, little);
    };

    if (tag(0) !== "XFIR" && tag(0) !== "RIFX") {
      throw new Error("The embedded Director container has an unknown signature.");
    }
    if (tag(0x0c) !== "imap") {
      throw new Error("The embedded Director movie has no valid imap chunk.");
    }

    const mmapPos = 0x2c;
    if (tag(mmapPos) !== "mmap") {
      throw new Error("The projector resource map does not contain mmap at the expected location.");
    }

    const resourceEntryLength = u16(mmapPos + 0x0a);
    const resourceCount = u32(mmapPos + 0x10);
    const entriesPos = mmapPos + 0x20;
    need(entriesPos, resourceCount * resourceEntryLength, "the projector resource entries");
    if (resourceEntryLength < 12 || resourceCount > 100000) {
      throw new Error("The projector resource map has invalid dimensions.");
    }

    const relativeBase = u32(entriesPos + 8);
    const files = [];
    let names = [];

    for (let i = 0; i < resourceCount; i++) {
      const pos = entriesPos + i * resourceEntryLength;
      const entryTag = tag(pos);
      const chunkSize = u32(pos + 4) + 8;
      const storedOffset = u32(pos + 8);
      const chunkOffset = storedOffset ? storedOffset - relativeBase : 0;

      if (entryTag === "File") {
        // Preserve every File slot, including zero-offset entries. The
        // projector dictionary is paired with this list by index; skipping
        // an empty slot shifts every later filename onto the wrong resource.
        files.push({ offset: chunkOffset, size: chunkSize, storedOffset });
      } else if (entryTag === "Dict" && storedOffset) {
        if (chunkOffset < 0 || chunkOffset + chunkSize > data.length) {
          throw new Error("The projector dictionary points outside the embedded resource data.");
        }
        if (chunkOffset < 0 || chunkOffset + chunkSize > data.length) continue;
        const dict = data.subarray(chunkOffset, chunkOffset + chunkSize);
        if (dict.length < 0x30) continue;

        let dictEndian = little;
        let tocLength = new DataView(dict.buffer, dict.byteOffset, dict.byteLength)
          .getUint32(8, dictEndian);
        if (tocLength > 0x10000) {
          dictEndian = !dictEndian;
          tocLength = new DataView(dict.buffer, dict.byteOffset, dict.byteLength)
            .getUint32(8, dictEndian);
        }
        const dv = new DataView(dict.buffer, dict.byteOffset, dict.byteLength);
        const dictU16 = p => {
          if (p < 0 || p + 2 > dict.length) throw new Error("Truncated projector dictionary.");
          return dv.getUint16(p, dictEndian);
        };
        const dictU32 = p => {
          if (p < 0 || p + 4 > dict.length) throw new Error("Truncated projector dictionary.");
          return dv.getUint32(p, dictEndian);
        };

        const nameCount = dictU32(0x18);
        if (nameCount > 100000) throw new Error("The projector dictionary contains an invalid name count.");
        let cursor = 0x20 + tocLength;
        const unknownLength = dictU16(cursor);
        cursor += 2 + Math.max(0, unknownLength - 0x12);
        names = [];

        for (let n = 0; n < nameCount; n++) {
          const length = dictU32(cursor);
          cursor += 4;
          if (length > 4096 || cursor + length > dict.length) {
            throw new Error("A filename in the projector dictionary is invalid.");
          }
          const bytes = dict.subarray(cursor, cursor + length);
          let name;
          try {
            name = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
          } catch (_) {
            name = new TextDecoder("windows-1252").decode(bytes);
          }
          names.push(name);
          cursor += length + ((4 - (length % 4)) % 4);
        }
      }
    }

    if (!names.length || !files.length) {
      throw new Error("The projector's File/Dict entries could not be read.");
    }

    const pairs = names.map((name, index) => ({name, file:files[index]}))
      .filter(item => item.file);
    const selected = pairs.find(item => /geepgamefull/i.test(item.name)) ||
      pairs.find(item => /\.dir$/i.test(item.name)) ||
      pairs.find(item => /\.dxr$/i.test(item.name));

    if (!selected) {
      throw new Error("The projector resource map did not list geepgamefull.dir or another Director movie.");
    }
    if (!selected.file.offset) {
      throw new Error("The geepgamefull entry has no valid embedded-file offset. The original projector map cannot be extracted safely.");
    }

    const movieOffset = selected.file.offset;
    need(movieOffset, 8, "the embedded movie header");
    const movieSize = u32(movieOffset + 4) + 8;
    if (movieSize < 0x70 || movieOffset + movieSize > data.length) {
      throw new Error("The embedded Director movie has an invalid size.");
    }

    const movie = data.slice(movieOffset, movieOffset + movieSize);
    const movieView = new DataView(movie.buffer, movie.byteOffset, movie.byteLength);
    // The embedded movie has its own byte-order marker. Do not assume it
    // always uses the same byte order as the outer Windows projector.
    const movieSignature = String.fromCharCode(...movie.subarray(0, 4));
    const movieLittle = movieSignature === "XFIR" || movieSignature === "FFIR";
    const movieBig = movieSignature === "RIFX" || movieSignature === "RIFF";
    if (!movieLittle && !movieBig) {
      throw new Error("The extracted resource has an unknown Director byte-order signature.");
    }
    const movieTag = (offset) => {
      if (offset < 0 || offset + 4 > movie.length) throw new Error("Truncated embedded movie.");
      let value = String.fromCharCode(...movie.subarray(offset, offset + 4));
      return movieLittle ? value.split("").reverse().join("") : value;
    };
    const movieU16 = offset => {
      if (offset < 0 || offset + 2 > movie.length) throw new Error("Truncated embedded movie map.");
      return movieView.getUint16(offset, movieLittle);
    };
    const movieU32 = offset => {
      if (offset < 0 || offset + 4 > movie.length) throw new Error("Truncated embedded movie map.");
      return movieView.getUint32(offset, movieLittle);
    };

    if (movieTag(0) !== "RIFX" && movieTag(0) !== "RIFF") {
      throw new Error("The extracted resource is not a Director movie container.");
    }

    // Convert projector-relative mmap offsets to movie-relative offsets,
    // matching the established Director projector extraction procedure.
    const mapEntryLength = movieU16(0x36);
    const mapEntryCount = movieU32(0x3c) - 1;
    const movieRelativeBase = movieU32(0x54);

    if (mapEntryLength < 4 || mapEntryCount > 100000 ||
        0x68 + mapEntryCount * mapEntryLength > movie.length) {
      throw new Error("The embedded movie's mmap table is invalid.");
    }

    movieView.setUint32(0x18, mmapPos, movieLittle);
    for (let i = 0; i < mapEntryCount; i++) {
      const pos = 0x68 + i * mapEntryLength;
      const absolute = movieU32(pos);
      if (absolute) {
        if (absolute < movieRelativeBase) {
          throw new Error("The embedded movie contains an invalid relative mmap offset.");
        }
        movieView.setUint32(pos, absolute - movieRelativeBase, movieLittle);
      }
    }

    // The projector trailer's final word is not part of the standalone movie.
    if (movie.length >= 4 && movieU32(movie.length - 4) !== 0) {
      movieView.setUint32(movie.length - 4, 0, movieLittle);
    }

    if (movieTag(mmapPos) !== "mmap") {
      throw new Error("Extraction validation failed: expected a real mmap chunk in the extracted movie.");
    }

    const fileType = movieTag(8);
    const extension = fileType === "MV93" ? ".dxr" :
      fileType === "FGDM" ? ".dcr" : ".dir";

    return {
      bytes: movie,
      filename: selected.name.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, extension),
      details: {
        projectorVersion: "Director projector",
        embeddedMovie: selected.name,
        movieChunkOffset: movieOffset,
        movieBytes: movie.length,
        container: movieTag(0),
        movieType: fileType,
        mmapValidated: true,
        resourceFileCount: files.length,
        dictionaryNameCount: names.length,
        selectedResourceOffset: movieOffset
      }
    };
  }

  async function prepareFile(file) {
    clearError();
    state.file = file;
    state.movieBytes = null;
    launch.disabled = true;
    fileName.textContent = file.name;
    setStatus("Reading " + file.name + "…");

    try {
      let bytes = new Uint8Array(await file.arrayBuffer());
      let name = file.name;

      if (name.toLowerCase().endsWith(".zip") ||
          (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
        setStatus("Checking ZIP contents locally…");
        const entry = await readZipEntry(bytes, [".exe", ".dxr", ".dir", ".dcr"]);
        bytes = entry.bytes;
        name = entry.name;
        setStatus("Extracted " + name + " from ZIP.");
      }

      let movie;
      if (name.toLowerCase().endsWith(".exe") ||
          (bytes[0] === 0x4d && bytes[1] === 0x5a)) {
        setStatus("Extracting the embedded Director movie…");
        movie = extractDirectorMovieFromProjector(bytes);
      } else if (
        (bytes[0] === 0x58 && bytes[1] === 0x46 && bytes[2] === 0x49 && bytes[3] === 0x52) ||
        (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x58)
      ) {
        movie = { bytes, filename: name, details: { outputBytes: bytes.length } };
      } else {
        throw new Error("Choose the original Gorillaz ZIP/EXE, or an extracted Director DXR/DIR/DCR file.");
      }

      state.movieBytes = movie.bytes;
      state.outputName = movie.filename;
      state.details = movie.details;

      const mb = (movie.bytes.length / 1048576).toFixed(2);
      setStatus("Director movie prepared locally · " + mb + " MB · Ready to launch.");
      launch.disabled = false;
    } catch (e) {
      console.error(e);
      showError(e?.message || "Unable to prepare this file.");
      setStatus("The original movie could not be prepared.");
      launch.disabled = true;
    }
  }

  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (file) prepareFile(file);
  });

  document.querySelectorAll(".edition").forEach(card => {
    const choose = () => {
      state.mode = card.dataset.mode;
      document.querySelectorAll(".edition").forEach(other => {
        const active = other === card;
        other.classList.toggle("selected", active);
        other.setAttribute("aria-pressed", String(active));
      });
      $("selectedMode").textContent = card.dataset.name;
    };
    card.addEventListener("click", choose);
    card.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        choose();
      }
    });
  });

  function loadRuntime() {
    if (state.runtimeReady || window.__finalDriveRuntimeLoading) {
      return window.__finalDriveRuntimeLoading || Promise.resolve();
    }

    window.__finalDriveRuntimeLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/dirplayer-polyfill.js";
      script.setAttribute("data-disable-flash", "");
      script.onload = () => {
        state.runtimeReady = !!window.DirPlayer;
        if (state.runtimeReady) resolve();
        else reject(new Error("DirPlayer runtime loaded but did not initialize."));
      };
      script.onerror = () => reject(new Error("Could not load the local DirPlayer runtime from vendor/."));
      document.head.appendChild(script);
    });

    return window.__finalDriveRuntimeLoading;
  }

  async function startGame() {
    clearError();
    if (!state.movieBytes) {
      showError("Choose the original game ZIP or EXE first.");
      return;
    }

    // Keep any noisy or unsupported audio silent until the user chooses
    // to enable the original soundtrack.
    installAudioGuard();
    setAudioMuted(true);

    // Request fullscreen synchronously from the Play-button gesture.
    const fullscreenRequest = gameShell.requestFullscreen
      ? gameShell.requestFullscreen({ navigationUI: "hide" })
      : Promise.reject(new Error("Fullscreen API unavailable"));

    gameShell.classList.toggle("remastered", state.mode === "remastered");
    gameShell.classList.toggle("classic", state.mode === "classic");
    menu.hidden = true;
    gameShell.hidden = false;
    setStatus("Starting the original Director movie…");
    setGameStatus("Requesting fullscreen and starting the original movie…");
    $("gameModeLabel").textContent = state.mode === "classic"
      ? "FINAL DRIVE · CLASSIC ORIGINAL PRESENTATION"
      : "FINAL DRIVE · REMASTERED HD PRESENTATION";

    try {
      await fullscreenRequest;
    } catch (e) {
      console.info("Fullscreen was not granted; use the in-game fullscreen control.", e);
    }

    try {
      await loadRuntime();
      if (!window.DirPlayer) throw new Error("The DirPlayer runtime is unavailable.");

      // Give Director a stable, same-origin virtual filename instead of a
      // blob: URL. This preserves a useful moviePath/movieName for Lingo.
      // The exact movie request is intercepted locally; no bytes are uploaded.
      if (!state.fetchRestore) {
        state.fetchRestore = window.fetch.bind(window);
        window.fetch = async function(input, init) {
          let requestUrl = "";
          let method = "GET";
          try {
            if (input instanceof Request) {
              requestUrl = input.url;
              method = input.method;
            } else {
              requestUrl = new URL(String(input), document.baseURI).href;
              method = (init && init.method) || "GET";
            }
          } catch (_) {
            return state.fetchRestore(input, init);
          }
          if (state.movieUrl && method.toUpperCase() === "GET") {
            try {
              const requested = new URL(requestUrl, document.baseURI);
              const target = new URL(state.movieUrl, document.baseURI);
              // Ignore query-string differences: DirPlayer may normalize a
              // URL before fetching, but the virtual movie path is stable.
              if (requested.origin === target.origin &&
                  decodeURIComponent(requested.pathname).toLowerCase() ===
                  decodeURIComponent(target.pathname).toLowerCase()) {
                state.movieDelivered = true;
                setGameStatus("Original movie bytes delivered to DirPlayer (" +
                  (state.movieBytes.byteLength / 1048576).toFixed(2) + " MB). Waiting for Director to parse it…");
                return new Response(state.movieBytes.slice(), {
                  status: 200,
                  headers: {
                    "Content-Type": "application/x-director",
                    "Content-Length": String(state.movieBytes.byteLength),
                    "Cache-Control": "no-store"
                  }
                });
              }
            } catch (error) {
              console.warn("Could not compare the virtual movie request URL:", error);
            }
          }
          return state.fetchRestore(input, init);
        };
      }
      state.movieDelivered = false;
      state.movieUrl = new URL(
        "runtime/" + encodeURIComponent(state.outputName),
        document.baseURI
      ).href;

      gameHost.replaceChildren();
      const embed = document.createElement("embed");
      embed.type = "application/x-director";
      embed.setAttribute("src", state.movieUrl);
      embed.setAttribute("width", "100%");
      embed.setAttribute("height", "100%");
      embed.style.cssText = "display:block;width:100%;height:100%;border:0;background:#000;";
      gameHost.appendChild(embed);

      setGameStatus("DirPlayer is loading " + state.outputName + "…");
      window.setTimeout(() => {
        if (!gameShell.hidden && !state.movieDelivered) {
          setGameStatus("DirPlayer has not requested the virtual movie file. The player handoff or URL is failing before file parsing.");
        }
      }, 12000);
    } catch (e) {
      console.error(e);
      showError(e?.message || "The game could not be started.");
      setStatus("Could not start the original movie.");
      setGameStatus("Runtime failed to start. Return and check the selected source.");
      menu.hidden = false;
      gameShell.hidden = true;
    }
  }

  launch.addEventListener("click", startGame);

  if (audioButton) {
    audioButton.addEventListener("click", () => setAudioMuted(!state.audioMuted));
    updateAudioButton();
  }

  fullscreenButton.addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) await gameShell.requestFullscreen({ navigationUI: "hide" });
      else await document.exitFullscreen();
    } catch (e) {
      setStatus("Fullscreen was blocked by the browser. Use its fullscreen control.");
    }
  });

  function returnToMenu() {
    // Reload to unmount DirPlayer's React/WASM player cleanly.
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    window.location.reload();
  }

  exitButton.addEventListener("click", returnToMenu);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !gameShell.hidden && document.fullscreenElement) {
      // Keep the game open; Escape exits browser fullscreen naturally.
    }
  });

  const dropZone = $("dropZone");
  ["dragenter", "dragover"].forEach(type => dropZone.addEventListener(type, e => {
    e.preventDefault();
    dropZone.classList.add("dragging");
  }));
  ["dragleave", "drop"].forEach(type => dropZone.addEventListener(type, e => {
    e.preventDefault();
    dropZone.classList.remove("dragging");
  }));
  dropZone.addEventListener("drop", e => {
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      input.files = e.dataTransfer.files;
      prepareFile(file);
    }
  });

  // Exposed only for local diagnostics; no game data is sent anywhere.
  window.FinalDriveSourceLoader = {
    extractDirectorMovieFromProjector,
    readZipEntry
  };
})();