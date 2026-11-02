# Ask Lisa design spec: Direction B2, paper and ink

This file is the single source of truth for the redesign. It targets iOS in light mode. Android must not break, but it is not a design target.

Precedence: `AGENTS.md`, then `src/ANIMATION_SPEC.md` for motion, then this file, then any vendored skill. `src/config/theme.ts` remains the only token source in code. The tokens below are proposed and reach code in a later increment.

---

## 1. Direction

"Paper and ink": a light paper ground, near-black ink, and about 95% neutral. The app should feel calm and editorial, with tasks first.

Color appears only for meaning:

| Color | Meaning | Where it appears |
|---|---|---|
| Red | Overdue | Text, checkbox ring, chip |
| Amber | Today | Dot, chip |
| Green | Done | Checkbox fill only, and only from the moment of completion |

Exception: on inverse (ink) screens, inverseError also marks the active recording state.

Exception: Settings shows each device calendar's own colour as a small decorative dot beside its name. It is the calendar's identity, not an app colour, and the name carries the meaning.

Rules:

- No cards for lists.
- No gradients.
- No emoji.
- No all-caps labels. Sentence case everywhere.
- Native iOS 26 posture: a floating pill tab bar with a separate trailing capture button. This is a custom approximation with no blur, not real Liquid Glass.

One bold move per screen. On Home it is the large Literata date header, and everything around it stays quiet.

---

## 2. Color tokens

### Light surfaces

| Token | Value | Role |
|---|---|---|
| `paper` | `#FAFAF8` | Screen ground |
| `surface` | `#FFFFFF` | Tab pill, sheets |
| `fill` | `#EEEEEA` | Chips, avatar, active tab, secondary button |
| `ink` | `#16181B` | Primary text, capture button, primary button |
| `ink2` | `#3F444A` | Secondary text, total chip text |
| `muted` | `#6A7077` | Meta text, inactive tab |
| `faint` | `#8A8F96` | Completed-task text only |
| `hairline` | `rgba(0,0,0,0.08)` | Row dividers |
| `checkRing` | `#8A8F96` | Open checkbox stroke |
| `overdue` | `#B42318` | Overdue text and ring |
| `overdueFill` | `#FDECEA` | Overdue chip ground |
| `today` | `#F2B227` | Decorative dots only, never text |
| `todayText` | `#7A4A00` | Today chip text |
| `todayFill` | `#FFF4D6` | Today chip ground |
| `done` | `#2F9E5B` | Checkbox fill only |
| `danger` | Reuses `overdue` `#B42318` | Destructive text |

### Inverse surfaces (Record, Auth, Lock)

These screens use an ink ground with paper text, replacing the current green.

The first three tokens below are additions to the proposed palette, needed because those screens have secondary text, inputs and errors. The existing light tokens fail on ink: `muted` is 3.55:1 and `overdue` is 2.71:1. `faint` passes at 5.46:1, but it is reserved for completed-task text.

| Token | Value | Role |
|---|---|---|
| `inverseMuted` | `#A9ACB0` | Secondary text on ink |
| `inverseFill` | `rgba(255,255,255,0.10)` | Input ground on ink |
| `inverseHairline` | `rgba(255,255,255,0.15)` | Input border, secondary button border |
| `inverseError` | `#FCA5A5` | Error text on ink (existing token, value kept) |
| `inverseBg` | `#16181B` (`ink`) | Ground (existing token, new value) |
| `inverseText` | `#FAFAF8` (`paper`) | Primary text (existing token, new value) |

### Contrast, WCAG 2.x

Ratios are computed from the hex values with the WCAG relative-luminance formula. The bar is 4.5:1 for text under 24px and 3:1 for larger text.

| Text | Background | Ratio | Use | Result |
|---|---|---|---|---|
| `ink` | `paper` | 17.02 | Titles, body | Pass |
| `ink` | `surface` | 17.79 | Text on sheets | Pass |
| `ink` | `fill` | 15.29 | Active tab label, avatar initial | Pass |
| `ink2` | `paper` | 9.40 | Section labels, links | Pass |
| `ink2` | `surface` | 9.83 | Sheet secondary text | Pass |
| `ink2` | `fill` | 8.45 | Total chip | Pass |
| `muted` | `paper` | 4.79 | Meta line | Pass |
| `muted` | `surface` | 5.00 | Inactive tab label | Pass |
| `overdue` | `paper` | 6.29 | Overdue meta, section label, destructive text | Pass |
| `overdue` | `surface` | 6.57 | Destructive text on sheets | Pass |
| `overdue` | `overdueFill` | 5.75 | Overdue chip | Pass |
| `todayText` | `paper` | 7.16 | Reserved | Pass |
| `todayText` | `todayFill` | 6.83 | Today chip | Pass |
| `surface` | `ink` | 17.79 | Primary button label | Pass |
| `paper` | `ink` | 17.02 | Text on inverse screens | Pass |
| `ink` | `paper` | 17.02 | Inverse primary button label | Pass |
| `inverseMuted` | `ink` | 7.81 | Inverse secondary text | Pass |
| `paper` | `inverseFill` over `ink` | 12.85 | Input text on ink | Pass |
| `inverseMuted` | `inverseFill` over `ink` | 5.89 | Input placeholder on ink | Pass |
| `inverseError` | `ink` | 9.37 | Error on ink | Pass |
| `inverseError` | `inverseFill` over `ink` | 7.07 | Error inside an input group | Pass |
| `faint` | `paper` | 3.12 | Completed-task text at 16pt | Exempt (disabled state) |

No proposed shade was adjusted, because every permitted pair passes. Three pairs fail and are therefore forbidden, rather than changing a shade:

| Forbidden pair | Ratio | Use instead |
|---|---|---|
| `muted` on `fill` | 4.30 | `ink2` on `fill` |
| `muted` on `ink` | 3.55 | `inverseMuted` on `ink` |
| `overdue` on `ink` | 2.71 | `inverseError` on `ink` |

Non-text elements, measured against the 3:1 bar of WCAG 1.4.11:

| Element | Background | Ratio | Result |
|---|---|---|---|
| `overdue` ring | `paper` | 6.29 | Pass |
| `done` fill | `paper` | 3.26 | Pass |
| White check | `done` | 3.41 | Pass |
| `checkRing` open ring | `paper` | 3.12 | Pass |
| `checkRing` switch track, off | `paper` | 3.12 | Pass |
| `today` dot | `paper` | 1.80 | Decorative: the word "Σήμερα" carries the meaning |
| `today` dot | `todayFill` | 1.72 | Decorative: the chip text carries the meaning |

---

## 3. Typography

Weight is expressed through font family, per the existing theme convention. No token sets `fontWeight`.

**Literata** appears only in the Home date header and the Record, Auth and Lock screen titles.

| Token | Family | Size/line | Use |
|---|---|---|---|
| `display` | `Literata_400Regular` | 44/48 | Home weekday, in `ink` |
| `displaySmall` | `Literata_400Regular` | 28/34 | Record, Auth and Lock titles, in `paper` on ink |

The brief does not give a size for the Record, Auth and Lock titles. 28/34 is a decision made for this spec: large enough to read as display type, and small enough to leave Record's central control dominant.

**Inter** is used for everything else.

| Token | Family | Size/line | Use |
|---|---|---|---|
| `title` | `Inter_600SemiBold` | 17/22 | Screen and sheet titles |
| `task` | `Inter_500Medium` | 16/22 | Task title |
| `body` | `Inter_400Regular` | 16/24 | Note text, chat, empty-state text |
| `meta` | `Inter_400Regular` | 13/18 | Task meta line, timestamps |
| `section` | `Inter_600SemiBold` | 12/16 | Section labels, sentence case, no tracking |
| `chip` | `Inter_500Medium` | 13/18 | Chip label |
| `chipCount` | `Inter_600SemiBold` | 13/18 | Chip count |
| `tabLabel` | `Inter_500Medium` | 10/12 | Inactive tab |
| `tabLabelActive` | `Inter_600SemiBold` | 10/12 | Active tab |
| `button` | `Inter_600SemiBold` | 16/22 | Buttons and the snackbar action (added: the brief gives no button style) |

Dynamic Type: body, task and meta text scale without a cap. Custom chrome text (tab labels, chips, buttons, snackbar) uses `maxFontSizeMultiplier` 1.3. The Home weekday uses `maxFontSizeMultiplier` 1.2, `numberOfLines={1}` and `adjustsFontSizeToFit` with `minimumFontScale` 0.8. The date line uses 1.3 and never shrinks.

---

## 4. Spacing and radii

Spacing is a 4pt scale: 4, 8, 12, 16, 20, 24. The screen gutter is 24.

| Radius token | Value | Element |
|---|---|---|
| `checkbox` | 11 | Checkbox, a circle at 22pt |
| `chip` | 16 | Chip at 32pt high |
| `activeTab` | 25 | Active tab inner pill at 50pt high, primary and secondary buttons |
| `tabPill` | 31 | Tab pill at 62pt high |
| `capture` | 31 | Capture button, a circle at 62pt |
| `avatar` | 22 | Avatar, a circle at 44pt |
| `field` | 22 | Text fields and the controls beside them, at the `field.height` token of 44pt: radius = half the control height |
| `fieldMultiline` | 16 | Multi-line text fields, which are too tall for half-height. In `theme.ts` |

Buttons sharing `activeTab` is a decision made for this spec, because the brief lists no button radius.

Floating shadow, shared by the tab pill and capture button:

```
shadowColor: ink, shadowOffset: { width: 0, height: 4 },
shadowOpacity: 0.10, shadowRadius: 16, elevation: 6
```

---

## 5. Components

All touch targets are at least 44pt. Components stay presentational per the `AGENTS.md` layer rules. Every custom pressable sets `accessibilityRole` and `accessibilityLabel`, and pressable elements use the press scale from section 7.

### TaskRow

```
(o)  Να πάρω τον γιατρό
     ● Σήμερα · Μαρία · 14:30
─────────────────────────────
```

- **Anatomy:** checkbox, title, one meta line, hairline divider. There is no card, ground or shadow.
- **Sizes:** 12 vertical padding, 12 between checkbox and text, `StyleSheet.hairlineWidth` divider. The divider starts at the text edge.
- **Checkbox:** a 22pt circle with a 1.5pt stroke, inside a 44pt touch target.
- **Title:** `task` in `ink`, at most 2 lines.
- **Meta line:** `meta` in `muted`, 1 line, in the order date · person · time. The person is the note's first person. Missing parts are omitted along with their separator, and the line is dropped if nothing remains. Nothing is guessed or backfilled, including from the note summary.
- **Press:** tapping the row opens `NoteDetail`. Long press keeps the existing delete confirmation.

| State | Checkbox | Title | Meta |
|---|---|---|---|
| Open | `checkRing` stroke | `ink` | `muted` |
| Today | `checkRing` stroke | `ink` | 6pt `today` dot before "Σήμερα" |
| Overdue | `overdue` stroke | `ink` | Date in `overdue`, the rest `muted` |
| Completed | `done` fill, white check | `faint` | `faint` |

Date labels are "Σήμερα", "Αύριο", or a short date such as "4 Νοε". A year is added only when it differs from the current one. Time appears only on timed items, as 24-hour `14:30`.

### Summary chips row

| Chip | Ground | Text | Example |
|---|---|---|---|
| Overdue | `overdueFill` | `overdue` | "2 εκπρόθεσμες" |
| Today | `todayFill` | `todayText`, with a 6pt `today` dot | "3 σήμερα" |
| Total | `fill` | `ink2` | "12 εργασίες" |

- 32pt high, radius 16, 12 horizontal padding, 8 between chips.
- A chip whose count is 0 is hidden. The row is removed when all are hidden.
- Singular forms: "1 εκπρόθεσμη", "1 εργασία".
- Total counts all open tasks.
- Chips are read-only, so the 44pt rule does not apply. The row is one accessibility element that reads all its counts.

### Section label

`section` in `ink2`, sentence case, 24 above and 4 below, `accessibilityRole="header"`. "Εκπρόθεσμες" uses `overdue`. Other labels stay neutral.

### FloatingTabBar

```
┌─────────────────────────────────┐  ╭───╮
│ ╭───────╮                       │  │   │
│ │  [✓]  │    [▤]        [◌]     │  │ ● │
│ │Εργασίες│ Σημειώσεις   Chat    │  │   │
│ ╰───────╯                       │  ╰───╯
└─────────────────────────────────┘
 ← 16                       12 gap    16 →
```

- **Anatomy:** a `surface` pill 62 high, radius 31, with the floating shadow, 16 from the left edge. It stretches to leave a 12 gap before the capture button.
- **Vertical position:** `barBottom = Math.max(insets.bottom, 16)`, which sits the bar directly above the home indicator area and keeps a 16 margin on devices with no inset.
- **Tabs, in this order:** Εργασίες, Σημειώσεις, Chat. Icon over label, equal widths, using the existing Ionicons (`checkmark-done-outline`, `document-text-outline`, `chatbubble-outline`).
- **States:** the active tab has a `fill` inner pill 50 high, radius 25, inset 6, with `ink` icon and `tabLabelActive`. An inactive tab has a `muted` icon and `tabLabel`.
- **Touch target:** at least 50pt high across each tab's full width.
- **Accessibility:** `accessibilityRole="tab"` with `accessibilityState={{ selected }}`.
- **Build:** React Navigation's custom `tabBar` prop, absolutely positioned by the component itself. No new packages and no blur.
- **Keyboard:** the bar and capture button hide while the keyboard is open, and return when it closes. Otherwise they would cover the Chat input and Notes search.

### CaptureButton

- A 62pt `ink` circle, radius 31, with a white Ionicons `mic` at 26pt and the floating shadow.
- It sits 16 from the right edge, trailing the tab pill by 12, with the same `barBottom`.
- It is visible on every tab and never hides on scroll. The only exception is the keyboard rule above.
- `accessibilityLabel="Ηχογράφηση"`, `accessibilityRole="button"`. No idle pulse.
- It navigates to the existing `Record` route.

### Scroll clearance

Every scrollable under the bar uses `paddingBottom = barBottom + 62 + 16`, so the last row clears the floating bar. On a device with a 34 inset that comes to 112. The Chat input docks at `barBottom + 62 + 8` while the keyboard is closed, and sits on the keyboard while it is open.

### Avatar button

A 44pt `fill` circle, radius 22, with the user's initial in `title` and `ink`. The initial is the first letter of the account email, uppercased, because the app stores no display name. With no email it shows Ionicons `person-outline`. It sits at the trailing end of the Home header and opens Settings. `accessibilityLabel="Ρυθμίσεις"`.

### Snackbar (undo)

- `ink` ground, radius 16, at least 48 high, 16 horizontal padding, 8 above the floating bar for undo on Home. Other uses keep their position.
- Message in `meta` with `inverseText` (`paper`) text. Action in `button` with `inverseText` (`paper`) text and a 44pt target.
- Copy: "Η εργασία ολοκληρώθηκε", action "Αναίρεση".
- Keeps the existing 4000ms default and the existing behavior where a new completion restarts the timer.

### Empty state

Text only: no emoji and no illustration. Title in `body` and `ink2`, hint in `meta` and `muted`, centered, with 8 between them. An empty screen says what fills it.

### Buttons

| Variant | Ground | Label | Height / radius |
|---|---|---|---|
| Primary | `ink` | `button`, `surface` | 50 / 25 |
| Secondary | `fill` | `button`, `ink` | 50 / 25 |
| Destructive text | None | `button`, `overdue` | 44 minimum |
| Inverse primary | `paper` | `button`, `ink` | 50 / 25 |
| Inverse secondary | None, `inverseHairline` border | `button`, `paper` | 50 / 25 |

Disabled buttons render at 0.4 opacity and are exempt from the contrast bar. Loading replaces the label with a small `ActivityIndicator` and keeps the button's width.

`ActionButton` draws the primary, secondary, inverse primary and inverse secondary rows: `PressableScale`, `accessibilityRole="button"`, label at the 1.3 multiplier, at least 50 high so a wrapped label can grow. While loading, the label stays in layout but invisible under the spinner, so the size never changes, the press is blocked and VoiceOver hears it as busy. `HomeEmptyState` still draws its own secondary button until it moves onto this.

### TextField

- `fill` ground with a 1pt border in `fill`, so there is no visible border at rest. On focus the border crossfades to `ink` and the floating shadow's opacity fades in, through the shared `useFocusGlow`.
- Text in `body`'s family and size in `ink`, placeholder in `ink2`. A single-line field has no line height, which would push iOS text off centre.
- Single-line: `field.height` 44, radius `field`. Multi-line: radius `fieldMultiline`, top-aligned, `body` line height, with its minimum height set by the caller.
- `accessibilityLabel` is required. Other `TextInput` props pass through.
- `variant="inverse"` is the field for ink screens (Auth): `inverseFill` ground, a 1pt `inverseHairline` border at rest, text in `inverseText` and placeholder in `inverseMuted`. On focus the border crossfades to `inverseText`, with no shadow, since a shadow would not show on ink. Size, radii and the 200ms timing are the light field's. The light variant is the default and is unchanged.
- `AnimatedSearchInput` draws the same look on its own until it moves onto this.

---

## 6. Home screen

Home is the Εργασίες tab and the app's initial route.

```
3 Νοεμβρίου
Τρίτη                         (Ι)

[2 εκπρόθεσμες] [● 3 σήμερα] [12 εργασίες]

Εκπρόθεσμες
Σήμερα
Αύριο
Πέμπτη 5 Νοεμβρίου
Αργότερα
Χωρίς ημερομηνία

Ολοκληρωμένες  8              ⌄
```

### Grouping

Sections appear in this order, and an empty section is not rendered.

| Section | Contents | Order within |
|---|---|---|
| Εκπρόθεσμες | Open, `due_date` before today | Oldest first |
| Σήμερα | Open, due today | Timed by time, then all-day |
| Αύριο | Open, due tomorrow | Timed by time, then all-day |
| One section per day, such as "Τετάρτη 4 Νοεμβρίου" | Open, due after tomorrow through Sunday of the current week | Timed by time, then all-day |
| Αργότερα | Open, due after that Sunday | Date ascending |
| Χωρίς ημερομηνία | Open, no `due_date` | Newest first |

- The week runs Monday to Sunday.
- On Saturday and Sunday no day sections appear.
- **Overdue uses device-local time.** It is a day boundary, compared with `toLocalDateString`. A timed task from earlier today stays in Σήμερα rather than turning overdue.
- Date buckets are recomputed when the app returns to the foreground, so they do not go stale across midnight.

### Completed tasks

"Ολοκληρωμένες" is a full-width disclosure row at the bottom of the list, inside the gutter: at least 52 high, 24 above, with a `hairline` along its top. The label is in `body` and `ink`, followed by its count in `body` and `muted`, with a 20pt `muted` Ionicons chevron at the trailing end, `chevron-down` when collapsed and `chevron-up` when expanded, swapped instantly. It expands the completed rows in place with no new route, sorted by `createdAt` descending, because `TaskWithContext` has no completion timestamp. It is hidden when the count is 0. Tapping a completed checkbox reopens the task.

### Layout

The list is a virtualized `SectionList` with the header and chips as its list header, so they scroll with the content. The header has a date line above the weekday, 4 between them: the date in `body` and `muted`, multiplier 1.3, never shrinking; the weekday in `display` and `ink`, one line, multiplier 1.2, shrinking to fit no lower than 0.8. The avatar sits at the trailing end, centered on the weekday line. VoiceOver reads one header, weekday first: "Κυριακή, 1 Νοεμβρίου". Side gutter 24, chips 16 below the weekday, pull-to-refresh via `RefreshControl`. A paper strip the height of the top inset stays above the list, so content doesn't scroll under the status bar.

### Greek copy

Copy uses the informal singular throughout and calls these items "εργασίες".

| State | Title | Hint or action |
|---|---|---|
| No tasks yet | "Ακόμα δεν υπάρχουν εργασίες" | "Πάτα το μικρόφωνο και πες τι έχεις να κάνεις." |
| No open tasks, some completed | "Δεν έχεις ανοιχτές εργασίες" | "Οι ολοκληρωμένες είναι πιο κάτω." |
| Nothing due today, others exist | No message | Other sections render normally |
| Completed list empty | Not applicable | The link is hidden |
| Load failure | "Δεν φορτώθηκαν οι εργασίες" | Secondary button "Δοκίμασε ξανά" |
| Completion failure | Snackbar "Η εργασία δεν ολοκληρώθηκε" | The row returns to open |
| Undo failure | Snackbar "Η αναίρεση απέτυχε" | No action |
| Reopen failure | Snackbar "Η αναίρεση απέτυχε" | The row stays completed |
| Delete failure | Snackbar "Η διαγραφή απέτυχε" | The row stays |
| Undo success | VoiceOver announces "Η ολοκλήρωση αναιρέθηκε" | No snackbar |
| Refresh failure with a list showing | No message | The list stays |
| Row delete confirmation | "Διαγραφή εργασίας;" | Existing buttons: Άκυρο, Διαγραφή |

While data loads, the date header renders at once and the list stays empty, with no full-screen spinner. Reads are local and fast, so a skeleton would only flash.

### Notes list

The Σημειώσεις tab. It has no bold move of its own and stays quiet.

- **Header:** the native header, titled "Σημειώσεις" in `title` and `ink` on a plain `paper` ground, with no shadow. No avatar.
- **Search band:** fixed under the header, inside the 24 gutter. The search field and filter button keep their current look until their own increment.
- **List:** a flat virtualized list inside the 24 gutter, with the scroll clearance from section 5 and pull-to-refresh.
- **Sections:** Σήμερα, Αυτή την εβδομάδα (from Monday), Παλαιότερα, newest first. An empty section is not rendered. Labels use the section label from section 5, all neutral.

```
Συνάντηση με τη Μαρία για το σπίτι, να
στείλω τα χαρτιά πριν την Παρασκευή
1 Νοε · 14:30 · 2 εργασίες
──────────────────────────────────────
```

- **Row anatomy:** summary and one meta line, hairline divider. There is no card, ground, shadow, date rail or arrow.
- **Sizes:** 12 vertical padding, `StyleSheet.hairlineWidth` divider starting at the text edge.
- **Summary:** `task` in `ink`, at most 2 lines, "—" when empty.
- **Meta line:** `meta` in `muted`, 1 line, in the order date · time · count. Missing parts are omitted along with their separator, and the line is dropped if nothing remains.
  - Date: the note's creation date as a short date such as "1 Νοε", with the year only when it differs from the current one. Omitted in the Σήμερα section.
  - Time: the creation time, 24-hour `14:30`.
  - Count: open tasks only, "1 εργασία" or "N εργασίες". Omitted at 0.
  - No person.

| State | Title | Hint or action |
|---|---|---|
| No notes yet | "Καμία σημείωση ακόμα" | "Πάτα το μικρόφωνο και πες ό,τι θέλεις να θυμάσαι." |
| Search or filter matches nothing | "Δεν βρέθηκαν σημειώσεις." | None |
| Load failure | "Δεν φορτώθηκαν οι σημειώσεις" | Secondary button "Δοκίμασε ξανά". The raw error is logged, never shown |

These use the empty state from section 5. While data loads the list stays empty, with no spinner.

### Note detail

The screen a note opens into. View mode comes first; edit and transcript-edit modes follow the state table.

- **Header:** the native header with the back chevron. The title is the note's creation date and time in `title` and `ink` on `paper`: "Σήμερα, 14:30" for today, otherwise a short date such as "1 Νοε, 14:30", with the year only when it differs from the current one. No header buttons.
- **Layout:** one scrolling column inside the 24 gutter, with no card, ground or shadow. In order:
  1. **Summary** in `body` and `ink`. Nothing renders when it is empty.
  2. **Εργασίες:** a section label, then the note's open tasks as TaskRow rows (section 5). The meta line is date · time with no person, since every row shares the note. Hidden when there are no open tasks.
     - **Not pressable:** the row body has nowhere to open, so it has no button role and no press scale. The checkbox, long-press delete and the accessibility actions work as on Home.
     - **Completion:** the same sequence, undo and reduced-motion behaviour as Home (section 7). The row stays until its collapse ends; Αναίρεση brings it back in place.
     - **Calendar:** a task with a due date has a chip under its meta line, at the text edge with 4 above: `fill` ground, radius `chip`, 32 high with its target stretched to 44, an Ionicons icon at 14pt and `chip` text, both in `ink2`. It reads "Προσθήκη στο ημερολόγιο" with `calendar-outline`, or "Στο ημερολόγιο" with `calendar` once added, and VoiceOver hears it as selected. Its text uses the 1.3 multiplier and may wrap to the full width, never truncating. The row also has an accessibility action, "Προσθήκη στο ημερολόγιο" or "Αφαίρεση από το ημερολόγιο". Home's rows have no calendar chip.
  3. **Άτομα** and **Θέματα:** a section label each, then a wrapping row of chips with 8 between them. Chips are `fill` with `chip` text in `ink2`, 32 high, radius `chip`, and look the same for people and topics: the labels carry the difference. Each section is hidden when empty.
  4. **Απομαγνητοφώνηση:** a disclosure row like "Ολοκληρωμένες" in section 6, without a count. It expands the transcript in place, in `body` and `ink2`. Hidden when there is no transcript.
  5. **Actions:** full-width rows at least 44 high, each with a `hairline` below it and one above the first: Αντιγραφή, Κοινοποίηση, Αποστολή σε…, Επεξεργασία, Επεξεργασία κειμένου in `body` and `ink`, then Διαγραφή in `button` and `overdue`, which keeps the existing confirmation. While a task is mid-completion, Επεξεργασία and Επεξεργασία κειμένου do nothing and read as disabled, so an edit can't save a just-completed task back as open.
- **Snackbar:** one snackbar at the bottom, 16 above the safe-area inset with the 16 side margins, since there is no floating bar here. It carries both the completion undo (section 5 copy and timing) and "Αντιγράφηκε" (1800ms), and a new message replaces the one showing.

| State | Title | Hint or action |
|---|---|---|
| Loading | No message | Empty paper, no spinner |
| Note no longer exists | "Η σημείωση δεν βρέθηκε" | "Μπορεί να έχει διαγραφεί." |
| Load failure | "Δεν φορτώθηκε η σημείωση" | Secondary button "Δοκίμασε ξανά". The raw error is logged, never shown |

#### Edit mode

Opened by Επεξεργασία. One column in the 24 gutter with no card, ground, border or shadow. Every field is a TextField (section 5). In order:

1. **Περίληψη:** a section label, then a multi-line field, 72 minimum.
2. **Εργασίες:** a section label, then one row per task: a multi-line field for the text and a single-line field for the due date under it, 8 apart, still free text "YYYY-MM-DD". At the trailing end, a 44pt Ionicons `close-circle` in `ink2`, "Διαγραφή εργασίας", which asks "Διαγραφή εργασίας;". Under the rows, "Νέα εργασία" with an Ionicons `add`, in `body` and `ink2`, at least 44 high, adds an empty row.
3. **Άτομα** and **Θέματα:** a section label each, then the chips in the Tag look with a trailing 14pt `close` icon. The whole chip is the remove target, stretched to 44, "Αφαίρεση <name>", and keeps the existing confirmation. Under them, a single-line field and a 44pt `fill` circle with Ionicons `add` in `ink2`, "Προσθήκη ατόμου" or "Προσθήκη θέματος".
4. **Buttons:** primary "Αποθήκευση" over secondary "Άκυρο", full width, 8 apart, 24 above. They stack because "Ενημέρωση περίληψης" doesn't fit half the width at the 1.3 multiplier, and both modes share the layout.

Αποθήκευση saves and returns to the note view; Άκυρο discards the draft. The scroll view keeps the focused field above the keyboard.

#### Transcript-edit mode

Opened by Επεξεργασία κειμένου.

- A section label "Επεξεργασία απομαγνητοφώνησης", then a multi-line field, 220 minimum, "Απομαγνητοφώνηση".
- A note in `meta` and `muted`, 12 below: "Θα ενημερωθούν μόνο η περίληψη και οι ετικέτες. Οι εργασίες παραμένουν όπως είναι."
- Primary "Ενημέρωση περίληψης" over secondary "Άκυρο", as in edit mode. The primary keeps the existing confirmation. While the summary regenerates it shows its loading state, and Άκυρο is disabled, since it can't stop the save already running.

### Chat

The Chat tab: questions about the user's own notes and tasks, answered by the agent. It has no bold move of its own and stays quiet.

- **Header:** the native header, titled "Chat" in `title` and `ink` on `paper`, with no shadow. The title matches the tab label.
  - While the conversation has messages, the trailing end carries a text button "Νέα συνομιλία" in `button` and `ink`, multiplier 1.3, at least 44 high, 24 from the trailing edge, with the press scale and `accessibilityRole="button"`. It is hidden while the conversation is empty.
  - It asks "Νέα συνομιλία;" with "Άκυρο" (cancel) and "Νέα συνομιλία", which clears the conversation. The conversation isn't stored, so the clear can't be undone.
- **Layout:** one virtualized list inside the 24 gutter, newest at the bottom, 16 between messages. The composer docks under it, so the list needs no scroll clearance of its own.
- **User message:** right-aligned, at most 80% of the width. `fill` ground, radius `fieldMultiline` (16), 8 vertical and 16 horizontal padding, no tail, no shadow. Text in `body` and `ink` (15.29:1), shown as typed with no Markdown. Nothing in `muted` goes inside it, since `muted` on `fill` is forbidden.
- **Assistant reply:** no ground and no padding box, full gutter width, left-aligned. Markdown in `body` and `ink` on `paper` (17.02:1).
- **Markdown:** paragraphs and list items 4 apart. Bold in `Inter_600SemiBold` with no `fontWeight`; italic in `Inter_400Regular` italic. `-` lists keep the library bullet, in `ink`. Links in `ink`, underlined. Headings and code, which the agent prompt doesn't ask for, render as plain body text.
- **No names, avatars or timestamps** on messages. Ground and alignment tell the two speakers apart, with no decorative colour.
- **Composer:** a multi-line TextField (section 5), radius `fieldMultiline`, `accessibilityLabel="Ερώτηση"`, placeholder "Ρώτησε κάτι…" in `ink2`. It grows with its text up to 120, then scrolls. It is not editable while the agent is thinking.
- **Send button:** a 44pt `ink` circle, radius `field`, beside the composer, 8 apart and bottom-aligned. A white Ionicons `arrow-up` at 20pt. `accessibilityRole="button"`, `accessibilityLabel="Αποστολή"`. Disabled while the composer is empty or the agent is thinking: 0.4 opacity, and VoiceOver hears it as disabled. No gradient, no shadow.
- **Dock:** `paper`, with no band and no hairline. The composer row sits inside the 24 gutter with 8 above and below it. While the keyboard is closed it docks at `barBottom + 62 + 8` (section 5, Scroll clearance); while it is open it sits on the keyboard and the bar hides. On Android the dock margin currently stays above the keyboard: a known, queued issue.
- **Thinking:** the list's footer, where the reply will appear, 16 below the last message: three 6pt dots in `muted` (decorative), 8 before "Σκέφτεται…" in `meta` and `muted` (4.79:1).
- **Error:** a failed answer appears as an ordinary assistant reply, "Κάτι πήγε στραβά, δοκίμασε ξανά." There is no retry button and the raw error is never shown.
- **Snackbar:** long-press copies a message and shows "Αντιγράφηκε" for 1800ms, floated at the top with 16 side margins, as on Notes.
- **Clarification:** under the assistant's question, inside the 24 gutter. Candidates are rows with no card, ground or border, divided by a `hairline` under each, 12 vertical padding, and the press scale. The snippet in `body` and `ink` with the match in `Inter_600SemiBold` and no colour, then 4 below a meta line "1 Νοε · summary" in `meta` and `muted`: the short date, with the year only outside the current year, as on Home. All candidates have equal emphasis; they keep the ranked order. Tapping one sends the follow-up message and doesn't open the note. "Κανένα από αυτά" and "Δοκίμασε αλλιώς" follow as `fill` chips, 8 apart and wrapping: `chip` text in `ink2`, multiplier 1.3, 32 high with the target stretched to 44, the press scale. They are local to Chat; `Tag` stays display-only. "Κανένα από αυτά" sends a follow-up, "Δοκίμασε αλλιώς" focuses the composer.
- **Accessibility:** the header button, composer and send button carry the roles and labels above. Each message is one element that reads "Εσύ: …" or "Απάντηση: …", the reply as plain text with its Markdown stripped, so links inside a reply aren't separate elements. Each has a "Αντιγραφή" accessibility action that copies like long-press, with the haptic and the snackbar. A new assistant turn, the error turn included, is announced once as plain text: never on mount, on a re-render or for the user's own message. Clarification rows are buttons labelled "snippet, 1 Νοε · summary"; the chips are buttons labelled with their text.
- **Dynamic Type:** message and composer text scale without a cap. The header button uses 1.3; the send icon doesn't scale.

| State | Title | Hint or action |
|---|---|---|
| Empty conversation | "Ρώτησε για τις σημειώσεις σου" | "Για παράδειγμα: «Τι έχω να κάνω αυτή την εβδομάδα;»". The empty state from section 5, at the top of the list. No header button |
| Thinking | No message | The thinking footer |
| Agent or network failure | Assistant reply "Κάτι πήγε στραβά, δοκίμασε ξανά." | None |

Not built: suggested prompts, a retry button, and task or note rows inside replies (replies are Markdown text).

### Settings

Pushed from the Home avatar. It has no bold move of its own and stays quiet.

- **Header:** the native header with the back chevron, titled "Ρυθμίσεις" in `title` and `ink` on `paper`, with no shadow.
- **Layout:** one scrolling column inside the 24 gutter on `paper`, with no card, ground or shadow, and `spacing.listBottomInset` below the last row. Nothing truncates, so at the largest text size the screen scrolls and sign-out stays reachable.
- **Sections:** in order Ασφάλεια (only when the device has Face ID or a passcode), Ημερολόγιο, Ειδοποιήσεις. Each starts with the section label from section 5, all neutral, then its rows.
- **Rows:** full-width, at least 44 high, 12 vertical padding, each with a `hairline` below it and one above the first in its group, as NoteDetail's actions. Labels in `body` and `ink`. A row's hint follows the group in `meta` and `muted`, 8 below.
- **Ασφάλεια:** "Face ID / Κωδικός" with the native `Switch` at the trailing end: track `ink` when on, `checkRing` when off (3.12:1 on `paper`, section 2). No extra haptic.
- **Ημερολόγιο:**
  - Without permission: one row, "Παραχώρηση πρόσβασης" while iOS can still ask, otherwise "Άνοιγμα Ρυθμίσεων iPhone", which opens the OS settings. Each has its hint.
  - With permission: one row per writable calendar. The calendar's own colour as a 10pt dot (decorative, hidden from VoiceOver), then its title in `body` and `ink` over its account in `meta` and `muted`. The selected calendar has an Ionicons `checkmark` at 20pt in `ink` at the trailing end, shown and hidden instantly, with no row tint. With no writable calendar, one `meta` line in `muted`: "Δεν βρέθηκε ημερολόγιο με δυνατότητα εγγραφής."
  - When the saved calendar has gone, a `meta` line in `ink2` above the rows asks for a new one. It is guidance, not an error, so it is not red.
  - iOS only: the Google Calendar help text in `meta` and `muted` closes the section: "Δεν βλέπεις το Google Calendar; Πρόσθεσε τον λογαριασμό Google στις Ρυθμίσεις iPhone → Εφαρμογές → Ημερολόγιο → Λογαριασμοί." It is plain text and opens nothing, since iOS gives no link to that page.
- **Ειδοποιήσεις:** without permission, the same two rows as Ημερολόγιο with their hints. With permission, one row "Ενεργές" in `body` and `ink2`, with no dot or glow.
- **Αποσύνδεση:** the last row, 24 below the sections, in `button` and `overdue` and left-aligned, like NoteDetail's Διαγραφή. It keeps the existing confirmation "Αποσύνδεση;" with "Άκυρο" and "Αποσύνδεση".
- **Press feedback:** every pressable row (permission, open-settings, calendar and sign-out) uses the press scale from section 7, through `PressableScale`. The hairline and minimum height stay on the unscaled hit area; only the contents scale.
- **Accessibility:**
  - The section labels are headers.
  - The switch is labelled "Κλείδωμα με Face ID ή κωδικό" and keeps its native role and on/off state.
  - Permission rows are buttons whose labels name their section, so they differ in the rotor while the visible text stays short: "Παραχώρηση πρόσβασης στο ημερολόγιο", "Παραχώρηση πρόσβασης στις ειδοποιήσεις", "Άνοιγμα Ρυθμίσεων iPhone για το ημερολόγιο", "Άνοιγμα Ρυθμίσεων iPhone για τις ειδοποιήσεις".
  - Calendar rows are buttons labelled "title, account", with `selected` on the chosen one. The dot and checkmark are hidden.
  - "Ενεργές" reads "Ειδοποιήσεις ενεργές". Sign-out is a button labelled "Αποσύνδεση".
  - Hints stay visible text, not accessibility hints, so sighted users see them too.
- **Copy:** the informal singular, as on Home: "διαλέξεις", "είχες", "Διάλεξε", "λαμβάνεις… σου", and "Ρυθμίσεις iPhone" for the OS settings, so they aren't confused with this screen.

| State | Title | Hint or action |
|---|---|---|
| Loading | No message | The section label alone, no rows and no spinner |
| Permission granted, no writable calendar | "Δεν βρέθηκε ημερολόγιο με δυνατότητα εγγραφής." | None |

### Record

Pushed from the capture button and the widget. An inverse screen: its one bold move is the central record control on a plain ink ground. Built in three increments: 5a the static screen, 5b the result card, 5c press feedback, accessibility, motion and copy. 6a made the take safe; 6b lets processing outlive the screen; 6c adds the take limit, the level bar and keep-awake.

- **Ground:** a plain `inverseBg` view. No gradient, no background glow, no rings.
- **Header:** the native header in `inverseBg`, with no shadow and an empty title. The back chevron stays, in `paper` (`inverseText`), with the root stack's minimal back display, so it carries no "Back" label.
- **Title:** "Νέα σημείωση" in the body, not the header: `displaySmall` in `inverseText`, `accessibilityRole="header"`, left-aligned inside the 24 gutter. It is static and never changes with the recording state.
- **Status line:** one line above the hero button, in the same place in every state, in `meta` (13/18, the `homeMeta` token) and `inverseMuted`, centred, multiplier 1.3. It has no fixed height, so it grows with the text size. It is not a live region: each change is announced once instead (Accessibility below).

| State | Status line |
|---|---|
| Idle | "Πάτα για ηχογράφηση" |
| Recording | An 8pt `inverseError` dot, 8 before "Ηχογράφηση 0:07" in `inverseText`: `formatElapsed` (m:ss) of the recorder's own duration, tabular digits. Under it, 8 apart, the level bar |
| Recording, from 2:30 | As recording, with a second line under the timer, 4 apart: "Απομένουν 0:29" in `meta`, `inverseText`, tabular digits, the whole seconds left to 3:00, counting down. Not shown while paused |
| Paused by the system (a call, Siri, the background) | "Η ηχογράφηση διακόπηκε · 0:20" in `inverseText`, tabular digits, no dot; the time is kept. Under it, 4 apart, "Πάτα το κουμπί για να κρατήσεις όσα είπες." in `meta` and `inverseMuted`, then the level bar as its still track |
| Stopping, then transcribing | A small `inverseText` spinner, 8 before "Μεταγραφή…", from the stop tap on |
| Extracting | The spinner, then "Οργάνωση σημείωσης…" |
| Empty | "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά.", the only empty message |
| Pipeline error | "Κάτι πήγε στραβά, δοκίμασε ξανά." in `inverseError`. The raw error goes to `console.error` only |
| Recording couldn't start | "Δεν ήταν δυνατή η έναρξη της ηχογράφησης." in `inverseError` |
| Stopped with no file, or the stop itself failed | "Κάτι πήγε στραβά, δοκίμασε ξανά." in `inverseError`; the failure is logged and the pipeline doesn't run |
| Done | "Έτοιμο" (kept from before) |
| Microphone, can ask | "Χρειάζεται πρόσβαση στο μικρόφωνο για να ηχογραφήσεις σημειώσεις." |
| Microphone, denied | "Η πρόσβαση στο μικρόφωνο έχει απορριφθεί. Ενεργοποίησέ την από τις Ρυθμίσεις iPhone." |

- **Hero button:** 156pt, 24 above and below. Idle: a solid `paper` (`inverseText`) circle with an `ink` mic icon. Recording or paused: `inverseError` fill with an `ink` stop icon, morphing to the rounded square; its tap finishes the take and processes it. No gradient, no shadow and no rings or arc around it. It uses the press scale (`PressableScale`), with the morph on its contents. From the stop tap until the take reaches the pipeline, while a run is in flight, and without microphone access, it is disabled at 0.4 opacity, as `ActionButton` is; a second tap does nothing. A new take starts only from idle, done, error or empty, never over one that is recording or paused.
- **Buttons:** `ActionButton`'s inverse variants (section 5, Buttons), 50 high, radius 25. "Δόμηση" is `inversePrimary`; "Άκυρο", "Παραχώρηση πρόσβασης" / "Άνοιγμα Ρυθμίσεων iPhone" and "Δοκίμασε ξανά" are `inverseSecondary`, since none is the only action on screen. The "Γράψε σημείωση" toggle is drawn as `inverseSecondary` locally on `PressableScale`, keeping its pencil icon and its VoiceOver label "Γράψε σημείωση με πληκτρολόγιο". It is hidden while recording or paused, while a run is in flight and once a note is done.
- **Paused:** the take can be kept or discarded, not continued. The hero stays red and finishes the take as when recording; while paused its VoiceOver label is "Αποθήκευση ηχογράφησης". "Απόρριψη" and the leave question work as while recording. When iOS resumes the recorder on its own (back from the background, or an interruption that ends with "should resume"), the screen simply shows recording again with the time continuing.
  - No "Συνέχεια": on device, `record()` on the paused recorder doesn't restart capture after a phone call, and continuing a take was dropped in 6c. `useRecorder` keeps `resume()`, unwired.
- **Level bar (6c):** `RecordLevelMeter`, under the status line's text while a take is recording or paused, 8 apart. One track 4 high, the hero's width (156), radius `full`, in `inverseHairline`, filled from the left in `inverseText` to the input level. The level is the recorder's metering (dBFS, read every `METER_POLL_MS`, 100 ms), mapped to 0..1 with `METER_FLOOR_DB` (−50) and below as empty. While paused, and under reduced motion, it is the still track with no fill. Hidden from VoiceOver.
- **Take limit (6c):** a take lasts at most 3:00 (`MAX_TAKE_MS` in `src/config/recording.ts`), because `gpt-4o-transcribe` stops at 2,000 output tokens and cuts a longer transcript off silently, and Greek costs more tokens per word. From 2:30 (`TAKE_WARNING_MS`) the countdown line shows. At 3:00 the take is stopped and saved through the stop tap's own path, never discarded: the screen and the hand-off are a manual stop's, and a tap at the same moment changes nothing. A paused take is never stopped, since its time stands still, and nothing stops while the app isn't active (going to the background pauses the take). If 3:00 arrives while the discard question is open, the take is saved; a later "Απόρριψη" just leaves.
- **Screen stays on (6c):** while a take is recording, through `expo-keep-awake` under `useRecorder`'s own tag. A stop (manual or at 3:00), a discard, a system pause, leaving Record and sign-out release it; it comes back if iOS resumes the take.
- **Recording format (6c):** mono AAC, 64 kbps, 44.1 kHz, `.m4a` (about 1.4 MB for 3:00). Recording is foreground only.
- **Discard:** while recording or paused, "Απόρριψη" sits under the hero: a text button in `button` and `inverseMuted`, at least 44 high, the press scale, multiplier 1.3, `accessibilityRole="button"`. It asks "Απόρριψη ηχογράφησης;" with the message "Η ηχογράφηση θα χαθεί.", "Άκυρο" (cancel) and "Απόρριψη" (destructive). "Απόρριψη" stops the take, deletes its file and returns to idle; no note is made. If the stop fails, it is logged and the file is still deleted; the screen returns to idle either way.
- **Processing outlives Record (6b):** the run belongs to the app (`PipelineRunProvider`, mounted in App.tsx above the lock and sign-in screens), not to the screen. Leaving during "Μεταγραφή…" or "Οργάνωση σημείωσης…" asks nothing and the run continues; only one run exists at a time, and the hero stays disabled while it does.
  - Record focused when the run finishes: the screen shows done, empty or the error as above, and no app-level message appears.
  - Record not focused: the result is an app-level message (below) and the screen never navigates. Reopening Record afterwards shows idle after a save or an empty take, and the error with "Δοκίμασε ξανά" after a failure.
  - Reopening Record during a run (capture button or widget) shows that run's status, with the hero disabled.
  - A failure keeps its file and stays until the user acts: a retry that saves, a new take, or sign-out. The message timing out deletes nothing. Retry repeats the failed step: transcription again for a transcription failure; for an extraction failure, extraction of the known transcript with no new transcription. Once the note is saved, nothing is retried (a later failure to read it back or schedule its reminders is logged, and the run counts as saved).
  - The audio file is deleted after a save or an empty take, when a new take abandons a failed run, and on sign-out. A failed run's file outlives an app kill only until iOS purges Caches.
  - Sign-out cancels the run: nothing more is written or scheduled, its file is deleted and no message is left for the next sign-in.
  - Notification permission is asked only while Record is focused. A run finishing elsewhere schedules reminders only when permission is already granted; granting it later in Settings fills them in.
- **App Lock and an open take:** while a take is recording or paused, backgrounding doesn't lock, because the lock screen would unmount the recorder and lose the take; the app returns to Record with the take intact. The next background after the take ends (stop or discard) locks as normal. Trade-off: for as long as a take is open, the app reopens without Face ID. A run still processing does lock, and its message waits until after unlock.
- **Leaving with an unsaved take:** while a take is recording or paused, the back button and the swipe back ask the same question (`usePreventRemove` in the screen). "Απόρριψη" discards and deletes, then leaves; "Άκυρο" stays and the take continues. Once stop is tapped the take belongs to the pipeline: leaving no longer asks, and "Απόρριψη" is gone. The header's long-press back menu is off.
- **Text mode:** a separate mode, not an expanding input. The input fills the space above its buttons: `paper` text in `body` (16/24, the `homeBody` token) on `inverseFill`, a 1pt `inverseHairline` border, radius `fieldMultiline`, placeholder in `inverseMuted`, `accessibilityLabel="Κείμενο σημείωσης"`. "Δόμηση" over "Άκυρο", 8 apart. While it builds, a spinner in `inverseText` over "Οργάνωση σημείωσης…" replaces both.
- **Copy:** "ηχογράφηση" throughout, never "εγγραφή"; the informal singular ("Πάτα", "Δοκίμασε"); "Ρυθμίσεις iPhone" for the OS settings.
- **Spacing:** the 24 gutter; spacing from the 4–24 scale only, with `spacing.listBottomInset` below the voice-mode content to clear the home indicator.
- **Status bar:** `expo-status-bar`'s `<StatusBar style="light" />`, rendered only while Record is focused, so a screen pushed over it (NoteDetail) keeps its own dark status bar.
- **Result card:** `NoteCard`, a light panel on the ink ground, full gutter width, 24 below the controls. `bgCard` ground, radius `radii.card` (16), no shadow, 20 inner padding.
  - Summary in `body` (16/24, the `homeBody` token) and `ink`. No title line.
  - "Εργασίες" through `HomeSectionLabel`: `section` in `ink2`, sentence case, 24 above and 4 below.
  - One `FollowUpRow` per task, with a `border` hairline between rows. A row has TaskRow's text and meta look and no checkbox: the text in `task` and `ink`, 12 vertical padding; then the meta line in `meta` (13/18, `homeMeta`) and `muted`, TaskRow's meta colour, built by TaskRow's own helper (`formatTaskMetaParts` over `noteTasks`), so the date reads "Σήμερα", "Αύριο" or "4 Νοε" (the year only outside the current one), then the time for a timed task. As in TaskRow, an overdue date is in `overdue` and a task due today has the 6pt `today` dot. Never the raw ISO date.
  - The calendar chip under the meta line, as NoteDetail draws it: a 32-high `fill` chip, radius `chip`, Ionicons `calendar-outline` / `calendar` at 14pt and `chip` text in `ink2`, reading "Προσθήκη στο ημερολόγιο" or "Στο ημερολόγιο". No "✓". Shown for a task with a due date, as before; it calls the same calendar toggle.
  - Tags as `Tag` draws them, 20 below the tasks.
  - A `border` hairline, then the transcript toggle "Εμφάνιση απομαγνητοφώνησης" / "Απόκρυψη απομαγνητοφώνησης" in `button` and `ink2`, with no glyphs. The open transcript in `body` and `ink2`.
  - A tap anywhere on the card that isn't a control opens NoteDetail, with the press scale on the whole card. For VoiceOver the card is not one element: the summary area is the open-note button, labelled "Άνοιγμα σημείωσης, <summary>", and the chips and the transcript toggle are their own elements.
  - The calendar chip is a button on `PressableScale`, its 32 height stretched to a 44pt target, labelled with its text then the task ("Προσθήκη στο ημερολόγιο, Να πάρω τον Νίκο τηλέφωνο"), `selected` while the task is in the calendar.
  - The transcript toggle is a button on `PressableScale`, at least 44 high, with `expanded` as its state.
  - Chrome text (chips, the toggle) uses the 1.3 multiplier; the summary, tasks, meta and transcript scale without a cap.
- **Accessibility:**
  - The hero is a button labelled "Έναρξη ηχογράφησης" / "Διακοπή ηχογράφησης", with `disabled` and `busy` (while transcribing or extracting) in its state.
  - Each status change is announced once, never on mount or a re-render: "Ηχογράφηση", "Η ηχογράφηση διακόπηκε", "Μεταγραφή", "Οργάνωση σημείωσης", "Η σημείωση αποθηκεύτηκε", and the empty, error and couldn't-start status texts. The ticking timer is never announced. Idle and the microphone states aren't announced.
  - The countdown is announced once per take when it starts: "Απομένουν 30 δευτερόλεπτα". Not again on a re-render or after a pause; the ticking countdown itself never is.
  - A take ending at 3:00 announces "Έφτασες το όριο των τριών λεπτών. Μεταγραφή" instead of "Μεταγραφή", once. Numbers are spelled out so VoiceOver reads them in the right case.
  - After a save, VoiceOver focus moves to the card's open-note element, once per note, through `AccessibilityInfo.sendAccessibilityEvent(…, "focus")`.
  - After an error, focus stays where it is; the announcement carries the message. Moving it to "Δοκίμασε ξανά" needs a ref through `ActionButton`, which it doesn't take yet.
- **Motion:** the morph spring, icon crossfade and timer entry (src/ANIMATION_SPEC.md RECORD) are instant under reduced motion, and the level bar is still.

### Auth

The sign-in and sign-up screen: one screen with two modes, shown when there is no session. An inverse screen with no bold move beyond its Literata title. 7a built the layout, fields, buttons and title; 7b the error text, the announcement and the cleanup of the tokens it left unused.

- **Ground:** a plain `inverseBg` view. No gradient and no form card: the fields sit directly on ink.
- **Status bar:** `expo-status-bar`'s `<StatusBar style="light" />`, rendered by the screen, so it lasts only while Auth shows.
- **Layout:** a `ScrollView` with `keyboardShouldPersistTaps="handled"` inside a `KeyboardAvoidingView` (`padding` on iOS, none on Android). The content is centred while it fits and scrolls when it doesn't, so on a small phone or at the largest text size, with the keyboard up, every control stays reachable. The 24 gutter on the sides; the safe-area top and bottom insets plus 24 above and below. Auth sits above the unlocked branch's safe-area provider, so it mounts its own `SafeAreaProvider`.
- **Title:** "Ask Lisa" in `displaySmall` (Literata) and `inverseText`, left-aligned in the gutter, `accessibilityRole="header"`, one line, multiplier 1.2. It is static: no logo and no float.
- **Subtitle:** 8 below the title, 24 above the fields, in `homeBody` (16/24) and `inverseMuted`. Sign in: "Οι σημειώσεις σου, πάντα κοντά σου". Sign up: "Δημιούργησε τον λογαριασμό σου".
- **Fields:** two `TextField`s with `variant="inverse"` (section 5), 12 apart.

| Field | Label and placeholder | Keyboard and autofill |
|---|---|---|
| Email | "Email" | `email-address`, `autoCapitalize` none, `autoCorrect` off, `autoComplete` email, `textContentType` emailAddress, Return key `next`: moves focus to the password |
| Password | "Κωδικός" | `secureTextEntry`, `autoCapitalize` none, `autoCorrect` off; sign in: `current-password` and `password`; sign up: `new-password` and `newPassword`; Return key `go`: submits |

  Both fields are not editable while a request is in flight. There is no show/hide control.
- **Error:** one line under the fields, 12 above the buttons, in `homeMeta` and `inverseError` (9.37:1 on ink), left-aligned. It shows Greek copy, never the service's message: `authErrorMessage` (`src/lib/authErrorMessage.ts`) maps the error's `code`, and falls back to «Κάτι πήγε στραβά, δοκίμασε ξανά.» for any other. The raw error goes to `console.error("[AuthScreen:handleSubmit]", error)`, once per failed submit, and the text is announced once per failed submit (`AccessibilityInfo.announceForAccessibility`), never on mount, on a re-render or when the mode switches. Two failed submits with the same error announce twice.

| Error | Text |
|---|---|
| `invalid_credentials` | «Λάθος email ή κωδικός.» |
| `user_already_exists`, `email_exists` | «Υπάρχει ήδη λογαριασμός με αυτό το email.» |
| `weak_password` | «Ο κωδικός πρέπει να έχει τουλάχιστον 6 χαρακτήρες.» |
| `email_address_invalid`, `validation_failed` when its message is about the email | «Το email δεν είναι έγκυρο.» |
| `over_request_rate_limit`, `over_email_send_rate_limit` | «Πολλές προσπάθειες. Δοκίμασε ξανά σε λίγο.» |
| A failed fetch (`AuthRetryableFetchError`, status 0) | «Δεν υπάρχει σύνδεση στο ίντερνετ. Δοκίμασε ξανά.» |
| Anything else, including a server 5xx | «Κάτι πήγε στραβά, δοκίμασε ξανά.» |

  The password rule is the 6 characters the Supabase project is set to; if that changes, so does the text.
- **Buttons:** `ActionButton`, full width, 8 apart.
  - Submit, `inversePrimary`: "Σύνδεση" in sign in, "Εγγραφή" in sign up. It shows its loading state while a request is in flight and is disabled (0.4) while the trimmed email or the password is empty.
  - Switch mode, `inverseSecondary`: "Δημιούργησε λογαριασμό" in sign in, "Έχω ήδη λογαριασμό" in sign up. It is never disabled and clears the error without touching what was typed. There is no prompt line above it: its label already says what the prompt would, and VoiceOver would read the same thing twice.
- **Behaviour is unchanged:** an empty trimmed email or an empty password submits nothing; the email is trimmed and the password is sent as typed; on success the screen does nothing and the session listener replaces it.
- **Accessibility:** the title is a header; the fields carry their labels; the buttons carry role, label and `disabled` / `busy` from `ActionButton`; the focus order is title, subtitle, email, password, error, submit, switch. Chrome text uses the 1.3 multiplier through `ActionButton`; the subtitle, fields and error scale without a cap.
- **Motion:** none of its own. Field focus and press scale come from `TextField` and `PressableScale`, and are instant under reduced motion (src/ANIMATION_SPEC.md LOGIN / REGISTER).
- **Known gap, not Auth's alone:** the field boundary on ink (`inverseHairline` over ink) is roughly 1.6:1, below the 3:1 of WCAG 1.4.11; the light field's `fill` on `paper` is lower still. Neither is changed here.

### Lock

The App Lock screen, shown when the lock engages (a cold launch with a session, or the app returning from the background) and until the biometric or passcode check succeeds. An inverse screen on Auth's shell, with no bold move beyond its Literata title. Lock behaviour is not part of this spec: `useAppLock` decides when it shows and when it prompts.

- **Ground and shell:** a plain `inverseBg` view with a `ScrollView`, as Auth, but with no `KeyboardAvoidingView`, since there are no inputs. The content is centred while it fits and scrolls when it doesn't, inside the 24 gutter and the safe-area top and bottom insets plus 24. Lock renders above the unlocked branch's safe-area provider, so it mounts its own (`SafeAreaProviderCompat`, the navigators' provider, which falls back to empty insets where native has none, as under test).
- **Status bar:** `<StatusBar style="light" />`, rendered by the screen.
- **Title:** "Ask Lisa" in `displaySmall` (Literata) and `inverseText`, left-aligned, `accessibilityRole="header"`, one line, multiplier 1.2.
- **Subtitle:** 8 below the title, 24 above the button, "Η εφαρμογή είναι κλειδωμένη." in `homeBody` and `inverseMuted`.
- **Button:** `ActionButton` `inversePrimary`, full width, "Ξεκλείδωμα". It calls the same unlock as before. There is no other control and no icon.
- **Prompt:** the system sheet reads «Ξεκλείδωσε το Ask Lisa» (`promptMessage`), with the fallback «Χρησιμοποίησε κωδικό» and the cancel «Άκυρο». iOS draws the sheet; the strings are ours.
- **States:** one. A cancelled or failed check leaves the screen as it is, with no message and no announcement; the button retries.
- **Accessibility:** the title is a header, the button carries role, label and state from `ActionButton`, and the order is title, subtitle, button. Contrast: `inverseText` on `inverseBg` 17.02, `inverseMuted` on `inverseBg` 7.81, the button label 17.02 (section 2).
- **Motion:** none of its own. The button's press scale comes from `PressableScale` and is off under reduced motion (src/ANIMATION_SPEC.md LOCK).
- **Not here:** the Face ID permission text (`NSFaceIDUsageDescription`, set by the `expo-local-authentication` plugin's default) and any exit from the lock screen.

### App-level messages

One message host in App.tsx (`PipelineMessageHost`) reports a note run that finished while Record wasn't focused. It reuses `Snackbar` unchanged.

| Result | Message | Action | Duration |
|---|---|---|---|
| Saved | "Η σημείωση αποθηκεύτηκε" | none | 4000ms |
| Failed | "Η σημείωση δεν αποθηκεύτηκε" | "Δοκίμασε ξανά", which retries the same run | 8000ms |
| Empty | "Δεν ακούστηκε τίποτα. Ηχογράφησε ξανά." | none | 4000ms |

- **Where:** over whatever screen is showing: 8 above the floating bar (`undoBottom`) while the tabs show; 16 above the safe-area inset on a pushed screen, as on NoteDetail; 16 side margins.
- **When:** never over the lock screen or the sign-in screen (it renders only in the unlocked branch, so it waits and shows after unlock), never while Record is focused, and not while the keyboard is open. Opening Record clears a failure's message, since Record then shows the error itself.
- **Accessibility:** announced once when it shows.
- Queued: on Home it shares the `undoBottom` slot with the completion undo snackbar, so the two can overlap if both show at once.

---

## 7. Motion

`src/ANIMATION_SPEC.md` wins on conflict.

Adopted into src/ANIMATION_SPEC.md on 2026-11-01.

### Completion sequence

| Time | Event |
|---|---|
| 0ms | Tap: write to the database, light haptic, ring starts filling |
| 0–200ms | Ring fills `done` green |
| 200ms | Check springs in, scale 0 to 1 |
| 200–600ms | Row holds |
| 600–800ms | Row height and opacity collapse, rows below move up |
| 600ms, or when the write resolves if later | Undo snackbar appears, and collapse starts |

- **Haptic:** `expo-haptics` is already installed (`~15.0.8`) and `TaskCheckbox` already fires `ImpactFeedbackStyle.Light`, so this is included, not deferred. It fires on completion only.
- **Undo:** "Αναίρεση" reopens the task and the row returns to its section.
- **Reduced motion:** every visual step becomes instant, through the existing `useReducedMotionPreference`. The haptic still fires.
- When the last row in a section leaves, its label disappears with it, with no animation of its own.

### Other motion

- Press scale is 0.97 on every pressable, with a spring back, and none under reduced motion. On a tab only the contents scale; the active pill swaps instantly.
- There is no tab-switch animation, neither content nor indicator.
- The capture button has no idle animation.

---

## 8. Patterns borrowed

These borrow the approach only, not the look.

| Source | Pattern |
|---|---|
| Things 3 | Color only for meaning, the circle-checkbox completion sequence, the date-led today view |
| iOS 26 | Floating pill tab bar with a trailing primary action |
| Todoist | Overdue-first grouping |
| Apple Reminders | Hairline rows, count chips |
| Voicenotes | One dominant capture control |

---

## 9. Migration notes

Reference counts come from a grep of `src/` and `App.tsx`, excluding `theme.ts` itself. They count `token.name` references and can miss dynamic access. The rows Settings 4a touched were recounted on 2026-11-02; the others are older snapshots.

### Tokens tests depend on

Keep these until the component and its test change together.

| Dependency | Test | Rule |
|---|---|---|
| `Inter_600SemiBold` for assistant bold text, with no `fontWeight` | `__tests__/ChatBubble.test.tsx:106` | Family stays loaded and in use |
| `colors.border` | `__tests__/ClarificationChips.test.tsx:113` | Name stays, value `hairline`: the clarification row divider |

### Colors

| Current | Refs | Action | New |
|---|---|---|---|
| `bg` | 9 | Rename, change value | `paper` |
| `bgCard` | 4 | Rename, change value | `surface` |
| `text` | 41 | Rename, change value | `ink` |
| `textSecondary` | 23 | Rename, change value | `ink2` |
| `textMuted` | 18 | Rename, change value | `muted` |
| `white` | 29 | Stays | Glyphs on `ink` and `done` |
| `accent` | 9 | Stays, change value | `#16181B` |
| `border` **(test)** | 12 | Stays, change value | `rgba(0,0,0,0.08)` |
| `borderLight` | 0 | Removed in Record 5b | `hairline` |
| `accentVivid` | 0 | Removed in Lock 8a | By role: `done` for completion, `ink` otherwise |
| `accentSoft` | 1 | Remove | `fill` |
| `accentFaint` | 4 | Remove | Transparent or `fill` |
| `destructive` | 2 | Remove | `danger` on light, `inverseError` on ink |
| `inverseBg` | 3 | Stays, change value | `#16181B` |
| `inverseText` | Via `type` | Stays, change value | `#FAFAF8` |
| `inverseTextSecondary` | 0 | Removed in Lock 8a: the legacy `type` tokens that used it now read `inverseMuted`, the same value | `inverseMuted` |
| `inverseTextMuted` | 0 | Removed in Lock 8a, as above | `inverseMuted` |
| `inverseGlass` | 0 | Removed in Auth 7b | `inverseFill` |
| `glassLight` | 2 | Remove | `inverseFill` |
| `inverseBorderGlass` | 0 | Removed in Auth 7b | `inverseHairline` |
| `borderGlass` | 3 | Remove | `inverseHairline` |
| `inverseError` | 0 | Stays | Now used |
| `scrim` | 1 | Stays, change value | `rgba(22,24,27,0.45)` |
| `filterPillBg`, `filterPillBgActive` | 1 each | Remove | Removed with `TaskFilterBar` |
| `gradientHeader` | 3 | Remove | `paper` |
| `gradientButton` | 0 | Removed in Chat 3b | `ink` |
| `gradientUserBubble` | 0 | Removed in Chat 3b | `ink` |
| `gradients.recordScreen` | 0 | Removed in Record 5a | `inverseBg` |
| `gradients.recordButton` | 0 | Removed in Record 5a | `paper` |
| `gradients.auth` | 0 | Removed in Auth 7b, with the `gradients` export | `inverseBg` |
| `gradients.authButton` | 0 | Removed in Auth 7b | `paper` |
| `inverseBgCard`, `inverseBgElevated`, `inverseAccentMuted`, `inverseRecordingMuted`, `inversePersonText`, `inversePersonBg`, `inverseTopicText`, `inverseTopicBg`, `inverseDueText`, `inverseDueBg`, `inverseBorder`, `inverseBorderFaint` | 0 | Remove | None |

Added: `fill`, `faint`, `checkRing`, `overdue`, `overdueFill`, `today`, `todayText`, `todayFill`, `done`, `inverseMuted`.

### Typography

| Current | Refs | New |
|---|---|---|
| `displaySerif` | 2, in the `App.tsx` header | `title`: this header moves to Inter |
| `titleSerif` | 0 | Renamed in Record 5a: `displaySmall` |
| `bodyReading` | 0 | Remove: note bodies use `body` |
| `headline` | 3 | `title` |
| `bodyLarge` | 3 | `body` |
| `body` | 3 | `body`, 15/22 becomes 16/24 |
| `bodyMedium`, `subhead`, `footnote` | 0 | Remove |
| `label` | 2 | `section`: uppercase and tracking removed |
| `caption` | 0 | Remove: it is all-caps |
| `meta`, `metaLarge` | 12, 0 | `meta` 13/18. `metaLarge` removed in Record 5b |
| `tabLabel` | 0 | `tabLabel`, `tabLabelActive` |
| `buttonHero` | 0 | Removed in Lock 8a: `button` |
| `buttonSmall` | 6 | `button` |

Also:

- Every current `type` token defaults to an inverse text color. New tokens default to `ink`, so Record, Auth and Lock must set their colors explicitly.
- `NoteListRow.tsx:135` hardcodes `Literata_500Medium`. It moves to Inter.
- `Literata_500Medium` and `Literata_600SemiBold` can stop loading in `App.tsx` after that.

### Spacing, radii, shadows

| Current | Refs | Action |
|---|---|---|
| `spacing.xs` to `spacing.xl` | 212 total | Stay, matching 4 to 24 |
| `spacing.xxl`, `spacing.xxxl` | 0, 0 | Removed in Lock 8a, their last user |
| `spacing.listBottomInset` | 3 | Stays while NoteDetailScreen, TagFilterSheet and SettingsScreen use it. Lists under the bar use the scroll clearance |
| **`radii.pill` = 8** | 15 | **Removed or renamed.** The name now misleads, since pills are 25 or 31. Rename the call sites that need 8, and move real pills to `chip` or `activeTab` |
| `radii.sm`, `radii.lg` | 0, 0 | Removed in Lock 8a, their last user |
| `radii.cardLg` | 1 | Stays: TagFilterSheet's top corners |
| `radii.cardSm` | 0 | Removed in Record 5b |
| `radii.card` | 1 | Stays: the Record result card's radius (16) since Record 5b |
| `radii.full` | 4 | Replace with the named circle radii where they apply |
| `radii.bubble`, `radii.bubbleTail`, `radii.inputPill` | 0 | Removed in Chat 3b. Messages and the composer use `fieldMultiline` |
| `shadows.light.card` | 0 | Removed in Record 5b: list rows have no shadow |
| `shadows.light.button` | 0 | Removed in Auth 7b, with `shadows.light` and `motion.ts`'s `authButtonShadow` |
| `shadows.light.bubbleUser` | 0 | Removed in Chat 3b |
| `shadows.dark.fab` | 0 | Removed in Record 5a, with the button's red recording shadow. `fabShadow` was removed with RecordFab |
| `recordButton` | 2 | `innerSize` and `innerRadius` stay. `outerSize` and `outerRadius` were removed with the rings in Record 5c |

### Behavior that must change

| Where | Today | Required |
|---|---|---|
| `TaskRow.tsx` | Falls back to `noteSummary` when there is no person | Omit it |
| `TaskCheckbox.tsx` | `hitSlop` 8 on 24pt, giving 40pt | 44pt target on 22pt |
| `taskBuckets.ts` | Notes Today buckets | Retired; Home groups in `lib/groupHomeTasks.ts` |
| `getTasksWithDueDates` | Used by reopenTask | Home uses getAllOpenTasks |
| `NotesListScreen.tsx` | Hosts `TodaySection` and `RecordFab` | `TodaySection` moves to Home; `RecordFab` is replaced by `CaptureButton` |
| `TasksScreen.tsx` | `TaskFilterBar` | Removed from Home |
| `TodaySection.tsx:19` | Snackbar copy with an em dash | "Η εργασία ολοκληρώθηκε" |
| `TodaySection.tsx:104` | "Τίποτα για σήμερα" with emoji | The section 6 copy |
| `TasksEmptyState.tsx` | Formal "σας", "ενέργειες" | The section 6 copy |
| No file in `src/` or `App.tsx` imports `LinearGradient` since Auth 7a | Gradients | Solid tokens. `expo-linear-gradient` stays installed until a task asks to remove it (`RecordScreen.test.tsx` still imports it) |

`__tests__/TodaySection.test.tsx` covers moved code and copy, so it needs updating in that increment.

The agent's `overdue` filter stays on Europe/Athens, per `AGENTS.md`. Home uses device-local time, so outside the Athens timezone the two can disagree near midnight. That difference is accepted in this spec.

### Screens without a spec here

This spec fully defines Home and the shared components, Notes and the note detail view, including its edit modes, Chat and Settings, in the "Notes list", "Note detail", "Chat" and "Settings" subsections of section 6. Record is fully defined in the "Record" subsection. Auth is defined in the "Auth" subsection. Lock is defined in the "Lock" subsection.

---

## 10. Deferred

- Dark mode
- Android design
- Swipe actions (needs gesture-handler)
- Blur or real Liquid Glass (needs expo-blur or native tabs)
- Record as modal
- Widget target
- Record auto-start
- Tab bar collapse on scroll
