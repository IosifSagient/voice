import { avatarInitial } from "../src/lib/avatarInitial";

describe("avatarInitial", () => {
  it.each([
    ["iosif@example.com", "I"],
    ["   maria@example.com", "M"],
    ["Zoe@example.com", "Z"],
    ["ιωσήφ@example.com", "Ι"],
    ["άννα@example.com", "Ά"],
    ["élodie@example.com", "É"],
  ])("%s gives %s", (email, initial) => {
    expect(avatarInitial(email)).toBe(initial);
  });

  it("takes the whole first code point, not half a surrogate pair", () => {
    expect(avatarInitial("😀@example.com")).toBe("😀");
    expect(avatarInitial("𝒶@example.com")).toBe("𝒶");
  });

  it.each([[""], ["   "], [null], [undefined]])("%p gives null", (email) => {
    expect(avatarInitial(email)).toBeNull();
  });
});
