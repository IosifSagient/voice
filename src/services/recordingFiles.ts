import { File } from "expo-file-system";

// Deletes a recording's audio file from the device. Never throws: a file that
// can't be removed is logged and left for the OS to purge from Caches.
export function deleteRecording(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch (err) {
    console.error("[recordingFiles:deleteRecording] failed to delete recording", err);
  }
}
