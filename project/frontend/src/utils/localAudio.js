/* Keeps a lecture's recording in this browser (IndexedDB), so it can be played
   without the server holding the file. Nothing here is sent anywhere. */

const DB_NAME = "lecture-companion-audio";
const STORE = "recordings";
const MEDIA_EXTENSIONS = /\.(mp3|wav|m4a|aac|flac|ogg|opus|wma|mp4|mov|mkv|webm)$/i;

/** True for audio or video files, judged by the browser's type or the name. */
export function isMediaFile(file) {
  if (!file) return false;
  if (/^(audio|video)\//.test(file.type || "")) return true;
  return MEDIA_EXTENSIONS.test(file.name || "");
}

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Local storage is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Saves the file for a lecture. Returns false when the browser refuses
    (private mode, storage full), so the caller can carry on without it. */
export async function saveLocalAudio(lectureId, file) {
  try {
    await run("readwrite", (store) => store.put(file, lectureId));
    return true;
  } catch {
    return false;
  }
}

/** The saved file for a lecture, or null. */
export async function loadLocalAudio(lectureId) {
  try {
    return (await run("readonly", (store) => store.get(lectureId))) || null;
  } catch {
    return null;
  }
}

export async function removeLocalAudio(lectureId) {
  try {
    await run("readwrite", (store) => store.delete(lectureId));
  } catch {
    /* nothing to clean up */
  }
}
