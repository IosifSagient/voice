import { useCallback, useMemo, useState } from "react";
import { RefreshControl, SectionList, StyleSheet, View } from "react-native";
import type { SectionListRenderItem } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { CompositeScreenProps } from "@react-navigation/native";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from "@react-navigation/native-stack";
import { useAllTasks } from "../hooks/useAllTasks";
import { useHomeCompletion } from "../hooks/useHomeCompletion";
import { CompletedLink } from "../components/CompletedLink";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { HomeHeader } from "../components/HomeHeader";
import { HomeSectionLabel } from "../components/HomeSectionLabel";
import { Snackbar } from "../components/Snackbar";
import { StarredTaskBlock } from "../components/StarredTaskBlock";
import { TaskRow } from "../components/TaskRow";
import { colors, floatingBar, spacing } from "../config/theme";
import { avatarInitial } from "../lib/avatarInitial";
import { formatHomeHeader } from "../lib/dateFormat";
import { useFloatingBarLayout } from "../lib/floatingBar";
import { countDueBuckets, groupHomeTasks, type HomeSection } from "../lib/groupHomeTasks";
import type { MainTabParamList, RootStackParamList } from "../types/navigation";
import type { TaskWithContext } from "../types/tasks";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Tasks">,
  NativeStackScreenProps<RootStackParamList>
> & {
  email?: string;
};

const COMPLETED_KEY = "completed";
const STARRED_KEY = "starred";
// A narrower window than the list's default, so expanding a long completed list
// doesn't mount every row at once.
const INITIAL_NUM_TO_RENDER = 12;
const MAX_TO_RENDER_PER_BATCH = 8;
const WINDOW_SIZE = 7;

export function HomeScreen({ navigation, email }: Props) {
  const {
    openTasks,
    doneTasks,
    loadedAt,
    loading,
    error,
    refresh,
    complete,
    reopen,
    remove,
    dismiss,
    star,
    reorderStarred,
  } = useAllTasks();
  const {
    phaseOf,
    isCompleting,
    onToggle,
    onDelete,
    onStar,
    onReorderStarred,
    onDragLift,
    undo,
    snackbar,
    dismissSnackbar,
  } = useHomeCompletion({ complete, reopen, remove, dismiss, star, reorderStarred });
  const insets = useSafeAreaInsets();
  const { scrollClearance, undoBottom } = useFloatingBarLayout();
  const [mountedAt] = useState(() => new Date());
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // A starred row is lifted: the list holds still until it drops.
  const [dragging, setDragging] = useState(false);
  const now = loadedAt ?? mountedAt;

  // «Με αστέρι» is drawn above the sections by StarredTaskBlock, so its rows can
  // be dragged; the other sections stay in the SectionList.
  const grouped = useMemo(() => groupHomeTasks(openTasks, now), [openTasks, now]);
  const starredTasks = useMemo(
    () => grouped.find((section) => section.key === STARRED_KEY)?.data ?? [],
    [grouped],
  );
  const openSections = useMemo(
    () => grouped.filter((section) => section.key !== STARRED_KEY),
    [grouped],
  );
  const dueCounts = useMemo(() => countDueBuckets(openTasks, now), [openTasks, now]);

  // A completing task is already in doneTasks while its open row is still showing.
  const visibleDone = useMemo(
    () => doneTasks.filter((task) => !isCompleting(task.id)),
    [doneTasks, isCompleting],
  );

  // The Completed link is the header of a final section, so a long list stays
  // virtualized once it's expanded. SectionList draws the header of a section
  // with no rows, which is what keeps the link there when collapsed.
  const sections = useMemo<HomeSection[]>(() => {
    if (visibleDone.length === 0) return openSections;
    return [
      ...openSections,
      {
        key: COMPLETED_KEY,
        title: "Ολοκληρωμένες",
        tone: "default",
        data: completedExpanded ? visibleDone : [],
      },
    ];
  }, [openSections, visibleDone, completedExpanded]);

  const handleOpen = useCallback(
    (task: TaskWithContext) => navigation.navigate("NoteDetail", { id: task.noteId }),
    [navigation],
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const renderItem: SectionListRenderItem<TaskWithContext, HomeSection> = useCallback(
    ({ item }) => (
      <TaskRow
        task={item}
        now={now}
        phase={phaseOf(item.id)}
        onOpen={handleOpen}
        onToggle={onToggle}
        onDelete={onDelete}
        onStar={onStar}
      />
    ),
    [now, phaseOf, handleOpen, onToggle, onDelete, onStar],
  );

  const renderSectionHeader = ({ section }: { section: HomeSection }) =>
    section.key === COMPLETED_KEY ? (
      <CompletedLink
        count={visibleDone.length}
        expanded={completedExpanded}
        onPress={() => setCompletedExpanded((expanded) => !expanded)}
      />
    ) : (
      <HomeSectionLabel title={section.title} tone={section.tone} />
    );

  const { weekday, date } = formatHomeHeader(now);

  // Rendered here, not as ListEmptyComponent: the Completed section stops that
  // from firing. A failed refresh with something loaded keeps the list silently.
  const emptyState = loading ? null : error && !loadedAt ? (
    <HomeEmptyState
      title="Δεν φορτώθηκαν οι εργασίες"
      action={{ label: "Δοκίμασε ξανά", onPress: refresh }}
    />
  ) : openTasks.length > 0 ? null : doneTasks.length > 0 ? (
    <HomeEmptyState
      title="Δεν έχεις ανοιχτές εργασίες"
      hint="Οι ολοκληρωμένες είναι πιο κάτω."
    />
  ) : (
    <HomeEmptyState
      title="Ακόμα δεν υπάρχουν εργασίες"
      hint="Πάτα το μικρόφωνο και πες τι έχεις να κάνεις."
    />
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.statusStrip, { height: insets.top }]} />
      <SectionList
        testID="home-list"
        style={styles.list}
        sections={sections}
        keyExtractor={(task) => task.id}
        initialNumToRender={INITIAL_NUM_TO_RENDER}
        maxToRenderPerBatch={MAX_TO_RENDER_PER_BATCH}
        windowSize={WINDOW_SIZE}
        stickySectionHeadersEnabled={false}
        scrollEnabled={!dragging}
        contentContainerStyle={[styles.content, { paddingBottom: scrollClearance }]}
        scrollIndicatorInsets={{ bottom: scrollClearance }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.accent}
          />
        }
        ListHeaderComponent={
          <>
            <HomeHeader
              weekday={weekday}
              date={date}
              avatarInitial={avatarInitial(email)}
              onAvatarPress={() =>
                navigation
                  .getParent<NativeStackNavigationProp<RootStackParamList>>()
                  ?.navigate("Settings")
              }
              overdueCount={dueCounts.overdue}
              todayCount={dueCounts.today}
              totalCount={openTasks.length}
            />
            {emptyState}
            <StarredTaskBlock
              tasks={starredTasks}
              now={now}
              phaseOf={phaseOf}
              onOpen={handleOpen}
              onToggle={onToggle}
              onDelete={onDelete}
              onStar={onStar}
              onReorder={onReorderStarred}
              onLift={onDragLift}
              onDragActiveChange={setDragging}
            />
          </>
        }
        extraData={phaseOf}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
      />
      <View
        testID="home-snackbar"
        pointerEvents="box-none"
        style={[styles.snackbar, { bottom: undoBottom }]}
      >
        <Snackbar
          visible={snackbar.visible}
          message={snackbar.message}
          actionLabel={snackbar.actionLabel}
          onAction={undo}
          onDismiss={dismissSnackbar}
          restartKey={snackbar.key}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  statusStrip: {
    backgroundColor: colors.bg,
  },
  list: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.xl,
  },
  snackbar: {
    position: "absolute",
    left: floatingBar.sideMargin,
    right: floatingBar.sideMargin,
  },
});
