import { TRANSCRIPTION_MODEL } from "../config/models";
import { openaiUpload } from "./openaiClient";

export async function transcribe(uri: string): Promise<string> {
  const form = new FormData();
  // React Native's FormData takes a { uri, name, type } file descriptor; the
  // DOM typings only know Blob.
  const file = { uri, name: "recording.m4a", type: "audio/m4a" };
  form.append("file", file as unknown as Blob);
  form.append("model", TRANSCRIPTION_MODEL);
  form.append("language", "el");

  const data = (await openaiUpload("/audio/transcriptions", form)) as { text: string };
  return data.text;
}
