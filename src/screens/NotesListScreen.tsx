import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View,
  Alert,
  ActionSheetIOS,
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useFocusEffect } from "@react-navigation/native";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList, MainTabParamList } from "../../App";
import { notesRepository } from "../services/notesRepository";
import { useDeleteNote } from "../hooks/useDeleteNote";
import { useNoteActions } from "../hooks/useNoteActions";
import { NoteListRow } from "../components/NoteListRow";
import { HomeSectionLabel } from "../components/HomeSectionLabel";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { AnimatedSearchInput } from "../components/AnimatedSearchInput";
import { TagFilterButton } from "../components/TagFilterButton";
import { TagFilterSheet } from "../components/TagFilterSheet";
import { Snackbar } from "../components/Snackbar";
import { duration } from "../config/motion";
import { useFloatingBarLayout } from "../lib/floatingBar";
import { groupNotesByDate } from "../lib/groupNotesByDate";
import { deriveTagChips, noteMatchesChip } from "../lib/noteTags";
import type { Note } from "../types/note";
import type { TagChip } from "../types/tags";
import { colors, spacing } from "../config/theme";

// How many rows, counted from the top, take part in the initial-mount /
// pull-to-refresh stagger (ANIMATION_SPEC.md NOTES > Note Rows — Staggered
// Entry). The spec gives no count; 8 is about one screenful.
const STAGGERED_CARD_COUNT = 8;

// What a row asked for: the long-press menu, or one of its entries directly
// (a VoiceOver action).
type NoteAction = "menu" | "copy" | "share" | "delete";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "NotesList">,
  NativeStackScreenProps<RootStackParamList>
>;

export function NotesListScreen({ navigation }: Props) {
  const [notes, setNotes] = useState<Note[]>([]);
  // Stable source for the tag filter bar's chip set — populated only from an
  // unfiltered, un-searched fetch (getAllNotes), never from a search result,
  // so the chips on offer don't appear/disappear as the user types into
  // search or narrows by chip (LOCKED DECISION 4).
  const [allNotesSnapshot, setAllNotesSnapshot] = useState<Note[]>([]);
  const [activeChip, setActiveChip] = useState<TagChip | null>(null);
  // View-level only (which modal is open) — the sheet's own onSelect still
  // goes straight to setActiveChip above; this just tracks whether it's shown.
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Gates ListEmptyComponent's empty-account copy so it can't paint on the
  // first render, before the initial listAll() below has resolved — that
  // window otherwise flashes "no notes yet" even on an account with notes.
  const [notesLoading, setNotesLoading] = useState(true);
  const { scrollClearance } = useFloatingBarLayout();

  // Entry-stagger bookkeeping (ANIMATION_SPEC.md NOTES). Refs, not
  // state — recomputed synchronously right before setNotes so the render
  // that picks them up is the same one the new `notes` array lands in;
  // turning them into state would just cause a redundant extra render.
  //
  // - entryPlanRef: note.id -> stagger delay (ms) for rows that should
  //   animate in on THIS notes update. A row absent from the map (the
  //   common case) gets `entryDelay: null` and never animates, no matter
  //   when FlatList actually mounts it — including a lazy mount triggered
  //   by scrolling further down an otherwise-unchanged list.
  // - seenNoteIdsRef: every id ever placed into `notes`, used to tell "a
  //   genuinely new note" (not in this set) apart from "a note re-fetched
  //   after search/focus that was already visible before."
  // - entryTokenRef: bumped on every recompute. Passed to NoteListRow as
  //   `entryToken` — the numeric replay signal, since `entryDelay` itself
  //   can legitimately repeat across two separate stagger runs.
  const entryPlanRef = useRef<Map<string, number>>(new Map());
  const seenNoteIdsRef = useRef<Set<string>>(new Set());
  const hasMountedRef = useRef(false);
  const entryTokenRef = useRef(0);

  const computeEntryPlan = (newNotes: Note[], forceRestagger: boolean) => {
    const plan = new Map<string, number>();
    if (forceRestagger || !hasMountedRef.current) {
      // Initial mount, or an explicit pull-to-refresh: stagger the first
      // STAGGERED_CARD_COUNT cards regardless of whether their ids were
      // already seen.
      newNotes.slice(0, STAGGERED_CARD_COUNT).forEach((n, i) => {
        plan.set(n.id, i * duration.cardEntryStagger);
      });
    } else {
      // Incremental update (search-as-you-type, focus refetch): only a
      // note id that has never appeared before gets an entrance, and it
      // gets one with no stagger — a single new card, not a re-stagger of
      // the whole list.
      for (const n of newNotes) {
        if (!seenNoteIdsRef.current.has(n.id)) plan.set(n.id, 0);
      }
    }
    for (const n of newNotes) seenNoteIdsRef.current.add(n.id);
    hasMountedRef.current = true;
    entryPlanRef.current = plan;
    entryTokenRef.current += 1;
  };

  const { deleteNote } = useDeleteNote();

  // The row an action is currently acting on, and which action. useNoteActions
  // must be called at top level, but which note it acts on is only known at
  // long-press (or VoiceOver action) time — held in state and bound here so
  // handleCopy/handleShare below always close over the row that asked.
  const [pendingAction, setPendingAction] = useState<{
    note: Note;
    action: NoteAction;
  } | null>(null);
  const {
    handleCopy,
    handleShare,
    snackbarVisible: copySnackbarVisible,
    snackbarMessage: copySnackbarMessage,
    dismissSnackbar: dismissCopySnackbar,
  } = useNoteActions(pendingAction?.note ?? null);

  const search = async (q: string) => {
    try {
      const isSearching = q.trim().length > 0;
      const results = isSearching
        ? await notesRepository.search(q.trim())
        : await notesRepository.listAll();
      computeEntryPlan(results, false);
      setNotes(results);
      // Same reasoning as onRefresh: only a full unfiltered fetch (empty
      // query) is a valid resync point for the chip snapshot — e.g. after
      // clearing the search box, or after search(query) re-runs post-delete.
      if (!isSearching) setAllNotesSnapshot(results);
      setError(null);
    } catch (e) {
      console.error("[NotesListScreen:search] failed", e);
      setNotes([]);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // Deferred to an effect (rather than run inline from the row) so the
  // handlers close over THIS render's handleCopy/handleShare — the ones
  // freshly bound to the just-set pendingAction.note — instead of the
  // previous render's stale closures. See Increment 4b Phase 1 notes. The
  // menu and the VoiceOver actions run the same three handlers.
  useEffect(() => {
    if (!pendingAction) return;
    const { note, action } = pendingAction;
    const run = (chosen: Exclude<NoteAction, "menu">) => {
      if (chosen === "copy") {
        handleCopy();
      } else if (chosen === "share") {
        handleShare();
      } else {
        Alert.alert("Διαγραφή σημείωσης;", undefined, [
          { text: "Άκυρο", style: "cancel" },
          {
            text: "Διαγραφή",
            style: "destructive",
            onPress: async () => {
              await deleteNote(note.id, {
                onDeleted: () => {
                  search(query);
                },
              });
            },
          },
        ]);
      }
      setPendingAction(null);
    };
    if (action !== "menu") {
      run(action);
      return;
    }
    // Android has no action sheet, and its Alert holds at most three buttons:
    // Back or a tap outside stands in for Άκυρο. No title, like the iOS sheet.
    if (Platform.OS === "android") {
      Alert.alert(
        "",
        undefined,
        [
          { text: "Αντιγραφή", onPress: () => run("copy") },
          { text: "Κοινοποίηση", onPress: () => run("share") },
          { text: "Διαγραφή", style: "destructive", onPress: () => run("delete") },
        ],
        { cancelable: true, onDismiss: () => setPendingAction(null) },
      );
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ["Αντιγραφή", "Κοινοποίηση", "Διαγραφή", "Άκυρο"],
        destructiveButtonIndex: 2,
        cancelButtonIndex: 3,
      },
      (buttonIndex) => {
        if (buttonIndex === 0) {
          run("copy");
        } else if (buttonIndex === 1) {
          run("share");
        } else if (buttonIndex === 2) {
          run("delete");
        } else {
          setPendingAction(null);
        }
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          const results = await notesRepository.listAll();
          computeEntryPlan(results, false);
          setNotes(results);
          setAllNotesSnapshot(results);
          setError(null);
        } catch (e) {
          console.error("[NotesListScreen:load] failed", e);
          setNotes([]);
          setError(e instanceof Error ? e.message : String(e));
        }
        setNotesLoading(false);
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  // Chip set for the filter bar: derived from the stable all-notes snapshot
  // (never from `notes`, which can be a search result) so it doesn't
  // appear/disappear as the user types or filters.
  const chips = useMemo(
    () => deriveTagChips(allNotesSnapshot),
    [allNotesSnapshot],
  );

  // The active chip narrows whatever `notes` already holds (search result OR
  // full fetch) — it intersects, it never replaces the fetch or re-queries
  // the DB (LOCKED DECISION 1).
  const filteredNotes = useMemo(
    () =>
      activeChip ? notes.filter((n) => noteMatchesChip(n, activeChip)) : notes,
    [notes, activeChip],
  );

  // Interleaves date-section headers into the flat FlatList data array.
  // Recomputed whenever the filtered notes change (a new fetch/search/refresh,
  // or the active chip) — the entry-stagger bookkeeping above (entryPlanRef
  // etc.) still operates on the fetched `notes` directly, keyed by note id,
  // so header rows never shift stagger positions or consume a stagger slot.
  // `now` is shared with the rows, so a row drops its meta date exactly when
  // it sits under Σήμερα.
  const { groupedItems, now } = useMemo(() => {
    const now = new Date();
    return { groupedItems: groupNotesByDate(filteredNotes, now), now };
  }, [filteredNotes]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const isSearching = query.trim().length > 0;
      const results = isSearching
        ? await notesRepository.search(query.trim())
        : await notesRepository.listAll();
      computeEntryPlan(results, true); // forceRestagger: pull-to-refresh always re-plays the stagger
      setNotes(results);
      // The chip snapshot only refreshes here when `results` IS the full
      // unfiltered set (not searching) — reusing it avoids a second query.
      // Refreshing mid-search leaves the snapshot as of the last full fetch,
      // per LOCKED DECISION 4 (chips must not shift while the user searches).
      if (!isSearching) setAllNotesSnapshot(results);
      setError(null);
    } catch (e) {
      console.error("[NotesListScreen:onRefresh] failed", e);
      setError(e instanceof Error ? e.message : String(e));
    }
    setRefreshing(false);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.searchBand}>
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrapper}>
            <AnimatedSearchInput
              placeholder="Αναζήτηση…"
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                search(t);
              }}
              returnKeyType="search"
            />
          </View>
          {chips.length > 0 && (
            <TagFilterButton
              activeChip={activeChip}
              onPress={() => setFilterSheetOpen(true)}
            />
          )}
        </View>
      </View>

      {chips.length > 0 && (
        <TagFilterSheet
          visible={filterSheetOpen}
          chips={chips}
          activeChip={activeChip}
          onSelect={(chip) => {
            setActiveChip(chip);
            setFilterSheetOpen(false);
          }}
          onCancel={() => setFilterSheetOpen(false)}
        />
      )}

      <FlatList
        style={styles.flatlist}
        data={groupedItems}
        keyExtractor={(item) => item.key}
        contentContainerStyle={[styles.list, { paddingBottom: scrollClearance }]}
        scrollIndicatorInsets={{ bottom: scrollClearance }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          // The raw error is logged in the catch, never shown.
          notesLoading ? null : error ? (
            <HomeEmptyState
              title="Δεν φορτώθηκαν οι σημειώσεις"
              action={{ label: "Δοκίμασε ξανά", onPress: () => search(query) }}
            />
          ) : query || activeChip ? (
            <HomeEmptyState title="Δεν βρέθηκαν σημειώσεις." />
          ) : (
            <HomeEmptyState
              title="Καμία σημείωση ακόμα"
              hint="Πάτα το μικρόφωνο και πες ό,τι θέλεις να θυμάσαι."
            />
          )
        }
        renderItem={({ item }) =>
          item.type === "header" ? (
            <HomeSectionLabel title={item.label} tone="default" />
          ) : (
            <NoteListRow
              note={item.note}
              entryDelay={entryPlanRef.current.get(item.note.id) ?? null}
              entryToken={entryTokenRef.current}
              now={now}
              onPress={() =>
                navigation.navigate("NoteDetail", { id: item.note.id })
              }
              onLongPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setPendingAction({ note: item.note, action: "menu" });
              }}
              onCopy={() => setPendingAction({ note: item.note, action: "copy" })}
              onShare={() => setPendingAction({ note: item.note, action: "share" })}
              onDelete={() => setPendingAction({ note: item.note, action: "delete" })}
            />
          )
        }
      />

      <View
        pointerEvents="box-none"
        style={styles.snackbarFloat}
      >
        <Snackbar
          visible={copySnackbarVisible}
          message={copySnackbarMessage}
          durationMs={1800}
          onDismiss={dismissCopySnackbar}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  // Same top-anchored float convention as NoteDetailScreen/ChatScreen's
  // snackbarFloat — see NoteDetailScreen's comment for why `top`, not `bottom`.
  snackbarFloat: {
    position: "absolute",
    top: spacing.base,
    left: spacing.base,
    right: spacing.base,
  },
  searchBand: {
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.base,
  },
  // TagFilterButton sits inline here, beside the search input, instead of on
  // its own row below the band (increment 3 follow-up) — reclaims that row's
  // vertical space now that the button no longer needs full width.
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  searchInputWrapper: {
    flex: 1,
  },
  flatlist: {
    flex: 1,
  },
  // The first section label's own 24 top margin spaces it from the band.
  list: {
    paddingHorizontal: spacing.xl,
  },
});
