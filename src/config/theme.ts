// Flat semantic token set. Light-surface tokens are unprefixed defaults;
// dark-surface tokens (LockScreen/splash, RecordScreen, Auth) take an
// `inverse*` prefix. Identical-hex tokens that shared a role across the
// old flat/light/dark namespaces this replaced were unified into one
// shared token (accentVivid, accentSoft, destructive, white, inverseBg,
// inverseTextMuted); everything else keeps its own hex even where an
// unprefixed/inverse pair happens to collide in name.
export const colors = {
  // Backgrounds
  bg:                "#FAFAF8",
  bgCard:             "#FFFFFF",
  fill:               "#EEEEEA",
  inverseBg:          "#16181B",
  inverseBgCard:      "#161A22",
  inverseBgElevated:  "#1E2330",

  // Accent
  accent:             "#16181B",
  accentVivid:        "#FAFAF8",
  accentSoft:         "#EEEEEA",
  accentFaint:        "#EEEEEA",
  inverseAccentMuted: "#0D2926",

  // Recording / destructive state
  destructive:          "#B42318",
  inverseRecordingMuted: "#2A1010",

  // Meaning colors (DESIGN_SPEC.md section 1): overdue, today, done
  overdue:     "#B42318",
  overdueFill: "#FDECEA",
  today:       "#F2B227",
  todayText:   "#7A4A00",
  todayFill:   "#FFF4D6",
  done:        "#2F9E5B",

  // Device calendars persist after creation, so this stays pinned rather
  // than following the app palette.
  calendarColor: "#0E7A54",

  // Text hierarchy
  text:                 "#16181B",
  textMuted:            "#6A7077",
  textSecondary:        "#3F444A",
  faint:                "#8A8F96",
  inverseText:          "#FAFAF8",
  inverseTextSecondary: "#A9ACB0",
  inverseTextMuted:     "#A9ACB0",
  inverseMuted:         "#A9ACB0",
  white:                "#FFFFFF",

  // Person tags — amber, warm but quiet (dark-surface only)
  inversePersonText: "#C9922A",
  inversePersonBg:   "#1C1608",

  // Topic tags — teal-green, distinct from accent (dark-surface only)
  inverseTopicText: "#2BB5A2",
  inverseTopicBg:   "#071916",

  // Due date chip (dark-surface only)
  inverseDueText: "#7ED8CF",
  inverseDueBg:   "#0D2926",

  // Structural / borders
  border:             "rgba(0,0,0,0.08)",
  borderLight:        "#EEEEEA",
  checkRing:          "#8A8F96",
  inverseBorder:      "#252A35",
  inverseBorderFaint: "#1C2130",
  inverseBorderGlass: "rgba(255,255,255,0.15)",
  inverseHairline:    "rgba(255,255,255,0.15)",

  // Status
  inverseError: "#FCA5A5",

  // Modal/sheet backdrop tint (e.g. TagFilterSheet).
  scrim: "rgba(22,24,27,0.45)",

  // RecordScreen and Auth glass fill (dark-surface only).
  inverseGlass: "rgba(255,255,255,0.10)",
  inverseFill:  "rgba(255,255,255,0.10)",

  gradientHeader:     ["#FAFAF8", "#FAFAF8", "#FAFAF8"],
  gradientButton:     ["#16181B", "#16181B"],
  gradientUserBubble: ["#16181B", "#16181B"],
} as const;

// Cross-screen gradient stops (spec DESIGN_SPEC.md) not tied to a single
// light/dark namespace. Record-only for now.
export const gradients = {
  recordScreen: {
    colors: ["#16181B", "#16181B"] as [string, string],
  },
  recordButton: {
    colors: ["#FAFAF8", "#FAFAF8", "#FAFAF8"] as [string, string, string],
  },

  // Auth screen (spec DESIGN_SPEC.md LOGIN/REGISTER) — dark gradient bg and
  // submit-button gradient. authButton shares stops with
  // colors.gradientButton but is referenced under gradients.* here for
  // semantic cleanliness on a dark screen.
  auth: {
    colors: ["#16181B", "#16181B", "#16181B"] as [string, string, string],
  },
  authButton: {
    colors: ["#FAFAF8", "#FAFAF8"] as [string, string],
  },
} as const;

// 4pt base spacing scale
export const spacing = {
  xs:   4,
  sm:   8,
  md:   12,
  base: 16,
  lg:   20,
  xl:   24,
  xxl:  32,
  xxxl: 48,
  // clears the home indicator at list bottom
  listBottomInset: 60,
} as const;

// Literata (serif, display/reading moments) + Inter (UI/body) — both cover
// Greek glyphs, loaded via useFonts in App.tsx. Only 400/500/600 weight
// files are loaded, so no token here sets `fontWeight`: with named-weight
// font files, a numeric fontWeight on top causes RN to synthesize a
// (wrong) weight on Android instead of picking the loaded file.
export const type = {
  displaySerif: {
    fontFamily: "Literata_600SemiBold",
    fontSize: 30,
    lineHeight: 36,
    color: colors.inverseText,
  },
  titleSerif: {
    fontFamily: "Literata_500Medium",
    fontSize: 22,
    lineHeight: 28,
    color: colors.inverseText,
  },
  // Note bodies in NoteDetail.
  bodyReading: {
    fontFamily: "Literata_400Regular",
    fontSize: 16,
    lineHeight: 26,
    color: colors.inverseText,
  },

  headline: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
    lineHeight: 24,
    color: colors.inverseText,
  },
  bodyLarge: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    lineHeight: 24,
    color: colors.inverseText,
  },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 22,
    color: colors.inverseText,
  },
  bodyMedium: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    lineHeight: 20,
    color: colors.inverseText,
  },
  subhead: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: colors.inverseText,
  },
  // Section headings: ΕΝΕΡΓΕΙΕΣ etc.
  label: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: "uppercase" as const,
    color: colors.inverseTextMuted,
  },
  meta: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    color: colors.inverseTextSecondary,
  },
  metaLarge: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 19,
    color: colors.inverseTextSecondary,
  },
  footnote: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 16,
    color: colors.inverseTextSecondary,
  },
  caption: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    textTransform: "uppercase" as const,
    letterSpacing: 0.5,
    color: colors.inverseTextMuted,
  },
  tabLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    lineHeight: 12,
    color: colors.inverseTextMuted,
  },
  tabLabelActive: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    lineHeight: 12,
    color: colors.text,
  },
  buttonHero: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 18,
    letterSpacing: 0.5,
    color: colors.white,
  },
  buttonSmall: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: colors.white,
  },

  // Home (DESIGN_SPEC.md section 3). homeBody and homeMeta are its `body` and
  // `meta`: the existing tokens of those names keep other screens' sizes.
  display: {
    fontFamily: "Literata_400Regular",
    fontSize: 44,
    lineHeight: 48,
    color: colors.text,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
    lineHeight: 22,
    color: colors.text,
  },
  task: {
    fontFamily: "Inter_500Medium",
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  homeBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },
  homeMeta: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  section: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    lineHeight: 16,
    color: colors.text,
  },
  chip: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  chipCount: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  button: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
} as const;

export const radii = {
  sm:   6,
  pill: 8,
  lg:   12,
  card: 16,
  full: 9999,

  // Chat-bubble radii (spec DESIGN_SPEC.md) — non-colliding additions,
  // existing keys above are untouched.
  bubble:     18, // bubble corner radius
  bubbleTail: 4,  // sharp "tail" corner on the pointing side
  inputPill:  22, // chat input field radius

  // Spec-exact note-card radius (DESIGN_SPEC.md) — distinct from the
  // existing radii.card (16); do not conflate the two.
  cardSm: 14,

  // Auth screen glass form card (spec DESIGN_SPEC.md) — distinct from
  // radii.card (16); do not conflate the two.
  cardLg: 20,

  // Floating tab bar and capture button (DESIGN_SPEC.md section 4).
  tabPill:   31,
  activeTab: 25,
  capture:   31,
  avatar:    22,

  // Home (DESIGN_SPEC.md section 4).
  checkbox: 11,
  chip:     16,

  // Snackbar (DESIGN_SPEC.md section 5).
  snackbar: 16,

  // Text fields and the controls beside them: half `field.height`.
  field: 22,
} as const;

// Neutral, subtle shadows (no colored glow).
export const shadows = {
  light: {
    card: {
      shadowColor: "#16181B",
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 6,
      elevation: 1,
    },
    bubbleUser: {
      shadowColor: "#16181B",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
      elevation: 3,
    },
    button: {
      shadowColor: "#16181B",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
      elevation: 4,
    },
  },

  // RecordScreen's button.
  dark: {
    fab: {
      shadowColor: "#16181B",
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.4,
      shadowRadius: 20,
      elevation: 8,
    },
  },

  // Shared by the tab pill and capture button (DESIGN_SPEC.md section 4).
  floating: {
    shadowColor: "#16181B",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 6,
  },
} as const;

// Record button dimensions — defined once so ring and button stay in sync
export const recordButton = {
  outerSize:   176,
  outerRadius: 88,
  innerSize:   156,
  innerRadius: 78,
} as const;

// Task checkbox (DESIGN_SPEC.md section 5).
export const taskCheckbox = {
  size:      22,
  stroke:    1.5,
  hitTarget: 44,
  iconSize:  16,
} as const;

// Snackbar (DESIGN_SPEC.md section 5).
export const snackbar = {
  minHeight:    48,
  actionTarget: 44,
} as const;

// Text fields and the controls beside them (DESIGN_SPEC.md section 4).
export const field = {
  height: 44,
} as const;

// Avatar button (DESIGN_SPEC.md section 5). The spec gives no icon size.
export const avatar = {
  size:     44,
  iconSize: 22,
} as const;

// Floating tab bar and capture button dimensions (DESIGN_SPEC.md section 5).
export const floatingBar = {
  barHeight:        62,
  sideMargin:       16,
  captureGap:       12, // between the tab pill and the capture button
  activePillHeight: 50,
  activePillInset:  6,
  captureSize:      62,
  minBottom:        16, // bar offset on devices with no bottom inset
  clearanceGap:     16, // last scroll row to the top of the bar
  chatDockGap:      8,  // Chat input to the top of the bar
  undoGap:          8,  // Home's undo snackbar to the top of the bar
  tabIconSize:      24,
  captureIconSize:  26,
} as const;
