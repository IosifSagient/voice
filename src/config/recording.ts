// Record's take limits and level meter (DESIGN_SPEC.md section 6, Record).

// gpt-4o-transcribe stops at 2,000 output tokens and cuts a longer transcript
// off without an error, and Greek costs more tokens per word than English, so
// a take ends at 3:00. It is stopped and saved there, never discarded.
export const MAX_TAKE_MS = 180_000;
// The countdown line and its one announcement start 30 seconds before the end.
export const TAKE_WARNING_MS = 150_000;

// How often the recorder's status (time and input level) is read: fast
// enough for the level bar to follow speech.
export const METER_POLL_MS = 100;
// The input level, in dBFS, read as silence: at or below it the bar is empty.
export const METER_FLOOR_DB = -50;
