import { colors } from "../src/config/theme";

// DESIGN_SPEC.md section 2, "sand and plum": the locked values.
describe("theme colours", () => {
  it("exports the sand and plum grounds, the violet accent and the recording red", () => {
    expect(colors.bg).toBe("#F3EEE6");
    expect(colors.accent).toBe("#5B3FD0");
    expect(colors.inverseBg).toBe("#2E2140");
    expect(colors.inverseRecording).toBe("#FF6B5E");
  });

  it("keeps the recording red apart from the error text", () => {
    expect(colors.inverseError).toBe("#FCA5A5");
    expect(colors.inverseRecording).not.toBe(colors.inverseError);
  });
});
