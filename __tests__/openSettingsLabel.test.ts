import { Platform } from "react-native";
import { openSettingsLabel } from "../src/lib/openSettingsLabel";

describe("openSettingsLabel", () => {
  it("names the iPhone settings app on iOS", () => {
    expect(openSettingsLabel()).toBe("Άνοιγμα Ρυθμίσεων iPhone");
  });

  it("names the settings plainly on Android, read at call time", () => {
    const restoreOS = jest.replaceProperty(Platform, "OS", "android").restore;
    try {
      expect(openSettingsLabel()).toBe("Άνοιγμα Ρυθμίσεων");
    } finally {
      restoreOS();
    }
  });
});
