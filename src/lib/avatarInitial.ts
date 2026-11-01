// DESIGN_SPEC.md section 5: the app stores no display name, so the avatar shows
// the email's first letter. Array.from splits by code point, not UTF-16 unit.
export function avatarInitial(email?: string | null): string | null {
  const first = Array.from(email?.trim() ?? "")[0];
  return first ? first.toLocaleUpperCase() : null;
}
