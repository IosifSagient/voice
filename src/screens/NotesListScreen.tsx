import { useState, useEffect, useCallback, useMemo } from "react";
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
import { useDeleteNote } from "../hooks/useDeleteNote";
import { useNotesList } from "../hooks/useNotesList";
import { useNoteActions } from "../hooks/useNoteActions";
import { NoteListRow } from "../components/NoteListRow";
import { HomeSectionLabel } from "../components/HomeSectionLabel";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { AnimatedSearchInput } from "../components/AnimatedSearchInput";
import { TagFilterButton } from "../components/TagFilterButton";
import { TagFilterSheet } from "../components/TagFilterSheet";
import { Snackbar } from "../components/Snackbar";
import { useFloatingBarLayout } from "../lib/floatingBar";
import { groupNotesByDate } from "../lib/groupNotesByDate";
import { deriveTagChips, noteMatchesChip } from "../lib/noteTags";
import type { Note } from "../types/note";
import type { TagChip } from "../types/tags";
import { colors, spacing } from "../config/theme";

// What a row asked for: the long-press menu, or one of its entries directly
// (a VoiceOver action).
type NoteAction = "menu" | "copy" | "share" | "delete";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "NotesList">,
  NativeStackScreenProps<RootStackParamList>
>;

export function NotesListScreen({ navigation }: Props) {
  const {
    notes,
    entryDelays,
    entryToken,
    allNotesSnapshot,
    error,
    loading: notesLoading,
    refreshing,
    load,
    search,
    refresh,
  } = useNotesList();
  const [activeChip, setActiveChip] = useState<TagChip | null>(null);
  // View-level only (which modal is open) — the sheet's own onSelect still
  // goes straight to setActiveChip above; this just tracks whether it's shown.
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { scrollClearance } = useFloatingBarLayout();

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
      load();
    }, [load]),
  );

  // Chip set for the filter bar: derived from the stable all-notes snapshot
  // (never from `notes`, which can be a search result) so it doesn't
  // appear/disappear as the user types or filters.
  const chips = useMemo(() => deriveTagChips(allNotesSnapshot), [allNotesSnapshot]);

  // The active chip narrows whatever `notes` already holds (search result OR
  // full fetch) — it intersects, it never replaces the fetch or re-queries
  // the DB (LOCKED DECISION 1).
  const filteredNotes = useMemo(
    () => (activeChip ? notes.filter((n) => noteMatchesChip(n, activeChip)) : notes),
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
            <TagFilterButton activeChip={activeChip} onPress={() => setFilterSheetOpen(true)} />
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
            onRefresh={() => refresh(query)}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          // The raw error is logged by useNotesList, never shown.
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
              entryDelay={entryDelays.get(item.note.id) ?? null}
              entryToken={entryToken}
              now={now}
              onPress={() => navigation.navigate("NoteDetail", { id: item.note.id })}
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

      <View pointerEvents="box-none" style={styles.snackbarFloat}>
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
