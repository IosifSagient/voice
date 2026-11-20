const IS_DEV = process.env.APP_VARIANT === "development";
// The preview APK installs beside the Play build: its own Android package and
// name. The name is shared, so an iOS preview build shows it too; iOS keeps
// the prod bundle ID.
const IS_PREVIEW = process.env.APP_VARIANT === "preview";

export default {
  expo: {
    name: IS_DEV
      ? "Ask Lisa Dev"
      : IS_PREVIEW
        ? "Ask Lisa Preview"
        : "Ask Lisa",
    slug: "heylisa",
    version: "1.1.0",
    scheme: IS_DEV ? "asklisa-dev" : "asklisa",
    orientation: "portrait",
    icon: "./assets/branding/icon.png",
    userInterfaceStyle: "light",

    ios: {
      supportsTablet: true,
      appleTeamId: "T58M6DT8J5",

      // Dev and TestFlight are now separate iOS apps.
      bundleIdentifier: IS_DEV
        ? "com.iosifsagient.heylisa.dev"
        : "com.iosifsagient.heylisa",

      associatedDomains: ["applinks:iosifsagient.github.io"],

      // Shared with the widget target (targets/widget), which inherits it.
      entitlements: {
        "com.apple.security.application-groups": [
          IS_DEV
            ? "group.com.iosifsagient.heylisa.dev"
            : "group.com.iosifsagient.heylisa",
        ],
      },

      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },

      // 1C8F.1: the App Group defaults shared with the widget. pod install merges
      // what React Native and Expo modules declare into this.
      privacyManifests: {
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
            NSPrivacyAccessedAPITypeReasons: ["CA92.1", "1C8F.1"],
          },
        ],
      },
    },

    android: {
      package: IS_DEV
        ? "com.iosifsagient.heylisa.dev"
        : IS_PREVIEW
          ? "com.iosifsagient.heylisa.preview"
          : "com.iosifsagient.heylisa",

      // Background: the iOS icon's ground (assets/branding/icon.png).
      adaptiveIcon: {
        backgroundColor: "#14141B",
        foregroundImage: "./assets/branding/adaptive-icon.png",
      },
      predictiveBackGestureEnabled: false,
      permissions: [
        "android.permission.RECORD_AUDIO",
        "android.permission.MODIFY_AUDIO_SETTINGS",
        "android.permission.READ_CALENDAR",
        "android.permission.WRITE_CALENDAR",
      ],
    },

    web: {
      favicon: "./assets/favicon.png",
    },

    plugins: [
      [
        "expo-audio",
        {
          microphonePermission:
            "Το Ask Lisa χρειάζεται πρόσβαση στο μικρόφωνο για να ηχογραφεί τις φωνητικές σου σημειώσεις.",
        },
      ],
      "expo-sqlite",
      [
        "expo-calendar",
        {
          calendarPermission:
            "Το Ask Lisa χρειάζεται πρόσβαση στο ημερολόγιό σου για να προσθέτει υπενθυμίσεις για τις εργασίες σου.",
        },
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/branding/splash-icon.png",
          imageWidth: 180,
          backgroundColor: "#2E2140",
        },
      ],
      "expo-secure-store",
      "expo-font",
      "expo-asset",
      "expo-notifications",
      "@bacons/apple-targets",
    ],

    extra: {
      // Runtime-readable mirror of the build-time IS_DEV flag above (same
      // APP_VARIANT source, not a second source of truth) — src/config/shareLink.ts
      // reads this via expo-constants to pick the dev vs. prod share-link prefix,
      // since app.config.js itself only runs at build/config time, not in the app bundle.
      appVariant: IS_DEV ? "dev" : "prod",
      eas: {
        projectId: "58f32cb5-f98c-42a9-bcdc-720df30af0fa",
      },
    },
  },
};
