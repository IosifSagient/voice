// Flat semantic token set: "sand and plum" (DESIGN_SPEC.md section 2).
// Light-surface tokens are unprefixed defaults; deep-screen tokens (Record,
// Auth, Lock) take an `inverse*` prefix.
export const colors = {
  // Backgrounds
  bg:                "#F3EEE6",
  bgCard:             "#FBF8F3",
  fill:               "#EAE3D8",
  inverseBg:          "#2E2140",

  // Accent: the primary action and selection. `white` is its glyph colour.
  accent:             "#5B3FD0",

  // Destructive text (ShareReceive)
  destructive:        "#B42318",

  // Meaning colors (DESIGN_SPEC.md section 1): overdue, today, done
  overdue:     "#B42318",
  overdueFill: "#FDECEA",
  today:       "#F2B227",
  todayText:   "#7A4A00",
  todayFill:   "#FFF4D6",
  done:        "#2B9254",

  // Device calendars persist after creation, so this stays pinned rather
  // than following the app palette.
  calendarColor: "#0E7A54",

  // Text hierarchy
  text:                 "#2A2233",
  textMuted:            "#6E6478",
  textSecondary:        "#4A4054",
  faint:                "#8A8094",
  inverseText:          "#F4EEFA",
  inverseMuted:         "#B9AECB",
  white:                "#FFFFFF",

  // Structural / borders
  border:             "#E2D9CC",
  checkRing:          "#8A8094",
  inverseHairline:    "#4A3A60",

  // Status
  inverseError: "#FCA5A5",
  // Record's recording fill and dot on plum. Not for text inside a field.
  inverseRecording: "#FF6B5E",

  // Modal/sheet backdrop tint (e.g. TagFilterSheet).
  scrim: "rgba(42,34,51,0.45)",

  // Field ground on plum screens (Record's text mode, Auth's TextField).
  inverseFill:  "rgba(255,255,255,0.10)",
} as const;

// 4pt base spacing scale
export const spacing = {
  xs:   4,
  sm:   8,
  md:   12,
  base: 16,
  lg:   20,
  xl:   24,
  // clears the home indicator at list bottom
  listBottomInset: 60,
} as const;

// Literata (serif, display/reading moments) + Inter (UI/body) — both cover
// Greek glyphs, loaded via useFonts in App.tsx. Only 400/500/600 weight
// files are loaded, so no token here sets `fontWeight`: with named-weight
// font files, a numeric fontWeight on top causes RN to synthesize a
// (wrong) weight on Android instead of picking the loaded file.
export const type = {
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
    color: colors.inverseMuted,
  },
  meta: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    color: colors.inverseMuted,
  },
  footnote: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 16,
    color: colors.inverseMuted,
  },
  caption: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    textTransform: "uppercase" as const,
    letterSpacing: 0.5,
    color: colors.inverseMuted,
  },
  tabLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    lineHeight: 12,
    color: colors.inverseMuted,
  },
  tabLabelActive: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    lineHeight: 12,
    color: colors.accent,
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
  // Record and Lock titles: set `inverseText` at the call site.
  displaySmall: {
    fontFamily: "Literata_400Regular",
    fontSize: 28,
    lineHeight: 34,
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
  pill: 8,
  card: 16,
  full: 9999,

  // TagFilterSheet's top corners — distinct from radii.card (16); do not
  // conflate the two.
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
  // Multi-line text fields, too tall for half-height.
  fieldMultiline: 16,
} as const;

// Neutral, subtle shadows (no colored glow).
export const shadows = {
  // Shared by the tab pill and capture button (DESIGN_SPEC.md section 4).
  floating: {
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.10,
    shadowRadius: 16,
    elevation: 6,
  },
} as const;

// Record button dimensions — defined once so the button and its morph's idle
// radius stay in sync
export const recordButton = {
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
