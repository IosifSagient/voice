# VoiceNote — Animation Spec for React Native

Use `react-native-reanimated` for all animations. All timings in ms.

Colors now follow the `DESIGN_SPEC.md` tokens. Any older color values below (greens, gradients) are superseded.

---

## GLOBAL (All Screens)

### Screen Transitions
- **Tab switch**: none
- **Push screen** (Settings, Record): standard iOS slide-from-right
- **Record modal** (deferred, DESIGN_SPEC section 10; Record is a push today): slide-up from bottom, 350ms spring (damping: 20, stiffness: 200)

### Tab Bar
- **Active tab**: `fill` inner pill changes instantly, no animation

---

## TOAST / SNACKBAR

Shared component (`Snackbar`), used by Home, Notes, NoteDetail, Chat and the app-level note message (App.tsx, DESIGN_SPEC.md "App-level messages"), which uses the same appear/dismiss.

### Appear / Dismiss
- **Appear**: fade `opacity` 0→1 + `translateY`, `duration.base` (200ms), `easing.out`
- **Dismiss**: fade `opacity` 1→0 + `translateY`, `duration.base`, `easing.out`
- Component stays mounted for the exit duration, then unmounts — not removed instantly on dismiss

---

## LOGIN / REGISTER

The Auth screen (DESIGN_SPEC.md section 6, Auth). It has no animation of its own.

### Title
- Static: no logo float and no idle loop

### Buttons
- Submit and switch-mode are `ActionButton`: `scale` 0.97 via `PressableScale`, spring back; none under reduced motion
- Loading: the spinner appears over the label instantly, no crossfade
- Disabled: `opacity` 0.4, swapping instantly

### Field Focus
- `TextField` `variant="inverse"`: border color `inverseHairline` → `inverseText`, `duration.inputFocus` (200ms), no shadow
- **Reduced motion**: instant

### Mode Switch and Error
- Sign in ⇄ sign up swaps the labels instantly, with no transition
- The error line appears and clears instantly

---

## LOCK

The App Lock screen (DESIGN_SPEC.md section 6, Lock). It has no animation of its own.

### Screen
- No entry animation and no transition: the lock screen and the app swap instantly
- Static title, no icon

### Button Press
- `ActionButton` `inversePrimary`: `scale` 0.97 via `PressableScale`, spring back
- **Reduced motion**: no press scale

---

## NOTES

### Note Rows — Staggered Entry
- On first load / pull-to-refresh, rows animate in sequentially
- Each row: `opacity` 0→1, `translateY` 12→0
- Duration: 300ms per row, stagger: 60ms delay between each
- Easing: ease-out
- **Reduced motion**: instant, no fade

### Note Row Press
- `scale`: 1.0 → 0.97 on press-in via `PressableScale`, spring back
- No darken

### Long Press
- Light haptic, then the action menu

### Filter Button Press
- `scale`: 0.97 via `PressableScale`, spring back

### Filter Sheet Open
- Native `Modal` slide, no custom animation

### Search Bar Focus
- Container: `borderColor` transition to accent, 200ms
- Inner glow: subtle shadow appears, 200ms

### Pull to Refresh
- Custom refresh indicator using accent color spinner

---

## NOTE DETAIL

### Open
- Push: standard native iOS slide-from-right

### Transcript Disclosure
- Same as Home's "Ολοκληρωμένες" row: text expands in place, chevron swaps instantly, press scale 0.97

### Action Rows Press
- `scale`: 0.97 via `PressableScale`, spring back

### Task Completion, Undo and Delete
- Same as TASKS below: Checkbox Toggle, Row Exit on Completion, Task Row Deletion, including reduced motion
- Task rows have no body press scale; the calendar chip uses 0.97 via `PressableScale`
- Star toggle: same as TASKS below, Star Toggle

### Snackbar
- Bottom slot, same appear/dismiss as TOAST / SNACKBAR; a new message swaps in without a second snackbar

### Field Focus (edit and transcript-edit)
- Border color: `bgCard` → `accent`, plus the floating shadow's opacity fading in, 200ms, as Search Bar Focus
- **Reduced motion**: instant

### Button Press (edit and transcript-edit)
- Primary, secondary, chip remove, add and delete buttons: `scale` 0.97 via `PressableScale`, spring back
- Loading: the spinner appears in place of the label instantly, no crossfade

---

## TASKS

### Checkbox Toggle (Pending → Complete)
- **Circle fill**: `done` fills from center outward, 200ms
- **Checkmark**: spring `scale` 0→1, starts at 200ms

### Checkbox Toggle (Complete → Pending)
- Reverse fill: shrink to center, 200ms
- Checkmark fades out: opacity 1→0, 150ms

### Row Exit on Completion
- **0ms**: tap; light haptic (completion only), circle fill starts
- **200ms**: circle fill ends, checkmark spring starts
- **200–600ms**: row holds, 400ms
- **600–800ms**: `height` and `opacity` collapse, 200ms; rows below move up
- **600ms, or when the write resolves if later**: undo snackbar appears, collapse starts
- **Reduced motion**: every visual step above is instant; the haptic still fires

### Task Card Swipe (deferred: gesture-handler is installed since the starred drag, but swipe is not built)
- Swipe left: reveals red "Delete" action, spring snap
- Swipe right: reveals green "Complete" action

### Task Row Deletion (delete only)
- `height` collapses to 0, `opacity` → 0, `scale` → 0.95, 300ms
- Rows below follow the collapsing height

### Star Toggle
- Tap the star button at the row's right edge. It has no press scale and no toggle animation: the icon swaps between outline and filled instantly
- The row moves between «Με αστέρι» and its date section instantly: Home has no list layout animation
- Light haptic on the toggle
- Reduced motion: nothing changes, there is no motion to remove

### Long Press
- Goes straight to the delete confirmation, the native alert, with no menu step and no custom animation
- Except a starred row on Home, where the hold lifts the row instead: see Starred Drag

### Starred Drag
Home's «Με αστέρι» rows only (`DraggableStarredRow`, tokens in `config/motion.ts`). Unstarred rows, completed rows and NoteDetail have no drag.
- **Hold**: `starredDrag.holdMs` (400ms) without moving more than about 10pt. Moving sooner scrolls the list as usual
- **Lift**: light haptic; the row scales to `starredDrag.liftScale` (1.03) and the `shadows.floating` shadow fades in, `duration.starredLift` (150ms), `easing.out`. It draws above the other rows on the screen's `bg` ground. The list stops scrolling until the drop
- **Drag**: the row follows the finger vertically. The other starred rows slide by the lifted row's height to open its new place, `duration.starredShift` (200ms), `easing.out`. The place changes when the row's middle passes a neighbour's middle; rows keep their measured heights, so a two-line row takes a longer move to pass. The row can't leave the starred block: past either end it stays first or last
- **Drop**: the row settles into its new place, `duration.starredDrop` (200ms), `easing.out`; the new order shows at once and is saved. A drop in its old place saves nothing. A failed save puts the old order back with «Η σειρά δεν αποθηκεύτηκε» in the snackbar
- **Release in place**: lifted and released within `starredDrag.tapSlop` (8pt): the row drops back at once and the delete confirmation opens
- **Reduced motion**: no scale and no shadow on the lift, and the other rows and the drop jump to their places. The haptic and the scroll lock stay

---

## CHAT

### Message Appear
- New message (user): slides in from right, `translateX` 40→0, `opacity` 0→1, `duration.slow` (300ms), `easing.out`
- New message (assistant): slides in from left, `translateX` -40→0, `opacity` 0→1, `duration.slow`, `easing.out`
- Only messages added while the screen is open animate, once, on their first mount; messages already there when the screen mounts, and a row remounted by list virtualisation, show at rest
- Reduced motion: none, the message appears at rest

### Thinking Indicator
- Three `muted` dots pulsing sequentially
- Each dot: `scale` 1.0→1.4→1.0, `opacity` 0.4→1.0→0.4, `easing.standard`
- Duration: 600ms per dot (`duration.thinkingDot` 300 each way), stagger: `duration.thinkingDotStagger` (200ms) between dots
- Loop: infinite while `isThinking === true`
- Container: slight `opacity` pulse 0.8→1.0, 1000ms (`duration.thinkingPulse` 500 each way)
- Reduced motion: static dots at full opacity and scale 1, no loop and no container pulse; the "Σκέφτεται…" text carries the meaning

### Clarification Rows Appear
- Staggered entry: each row `opacity` 0→1, `translateY` 8→0, `easing.out`
- Duration: `duration.medium` (250ms), stagger: `duration.clarificationStagger` (100ms)
- The two action chips appear with the message, no entry of their own
- No border pulse
- Reduced motion: none

### Clarification Row and Action Chip Press
- `scale`: 0.97 via `PressableScale`, spring back
- No tint, no select bounce, and the other rows don't fade

### Send Button
- **Press**: `scale` 0.97 via `PressableScale`, spring back; none under reduced motion
- **Disabled**: `opacity` 0.4, swapping instantly. No enable spring, no scale, no arrow movement
- **After send**: the composer clears at once, and the message appears (see Message Appear above)

### New Conversation Button
- **Press**: `scale` 0.97 via `PressableScale`, spring back
- The confirmation is the native alert, no custom animation

### Scroll
- New content scrolls the list to its end, animated
- Reduced motion: the scroll jumps, no animation

---

## RECORD

No background glow, no pulse rings and no recording arc: the ground is plain `inverseBg`, and recording shows as the red fill and the status line (DESIGN_SPEC.md section 6, Record).

### Record Button Press
- `scale`: 1.0→0.97 on press-in, through `PressableScale`
- On press: the button morphs to a rounded square (borderRadius 78→40 on the 156pt button), 300ms spring (`spring.recordMorph`)
- Icon: mic icon crossfades to stop icon (square), 200ms

### Recording State
- Fill turns `inverseRecording`
- Timer text "Ηχογράφηση 0:07" appears in the status line: `opacity` 0→1, `translateY` -8→0 (`recordTimerEntryTranslateY`), 200ms, `easing.out`
- Level bar (`RecordLevelMeter`): the fill's width eases to each new level over one poll, `duration.instant` (100ms, the same as `METER_POLL_MS`), `easing.out`. It appears with the take, with no entry animation of its own
- Countdown line "Απομένουν 0:29" from 2:30: no animation; it appears and ticks in place

### Paused
- No animation: the timer row stays in place, its dot goes and the text reads "Η ηχογράφηση διακόπηκε · 0:20" instantly, with its hint line appearing under it. The button keeps its recording shape and fill
- The level bar empties at once to its still track, with no animation

### Stop Recording
- Button morphs back to circle (borderRadius 40→78), 300ms spring
- Icon: stop → mic crossfade, 200ms

### Processing
- No animation beyond the system spinner beside the status text; the hero dims to 0.4 while disabled, instantly

### Text Mode
- A separate text mode (no expand): "Γράψε σημείωση" swaps the voice controls for a full-height input, with no animation of its own
- Keyboard-aware: the mode sits above the keyboard

### Reduced Motion
- Button morph, icon crossfade and timer entry: instant, no spring or timing
- Level bar: still, the track with no fill, whatever the level
- `PressableScale`'s own path: no press scale

---

## SETTINGS

### Open
- Push: standard native iOS slide-from-right
- No entry animation and no stagger: the rows are there when the screen arrives

### Lock Switch
- Native `Switch`, its own animation only: no custom thumb or track crossfade
- No haptic beyond what iOS gives the native control

### Row Press
- Permission, open-settings, calendar and sign-out rows: `scale` 0.97 via `PressableScale`, spring back
- Sign-out has no colour flash; its confirmation is the native alert, no custom animation

### Calendar Selection
- The checkmark moves to the chosen row instantly: no spring, no scale, no row tint

### Notifications Status
- "Ενεργές" is plain text: no dot, glow or animation

### Reduced Motion
- `PressableScale`'s own path: no press scale. Nothing else on the screen animates

---

## Implementation Pattern (Reanimated)

```jsx
// Example: Staggered card entry
const CardList = ({ items }) => {
  return items.map((item, i) => (
    <Animated.View
      key={item.id}
      entering={FadeInDown.delay(i * 60).duration(300).easing(Easing.out(Easing.ease))}
    >
      <TaskCard {...item} />
    </Animated.View>
  ));
};
```

---

## Priority Order
1. Record button morph (hero interaction)
2. Chat message appear + thinking dots
3. Checkbox completion sequence
4. Staggered card entry (notes)
5. Everything else
