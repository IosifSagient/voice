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
import { CompletedLink } from "../components/CompletedLink";
import { HomeEmptyState } from "../components/HomeEmptyState";
import { HomeHeader } from "../components/HomeHeader";
import { HomeSectionLabel } from "../components/HomeSectionLabel";
import { TaskRow } from "../components/TaskRow";
import { colors, spacing } from "../config/theme";
import { avatarInitial } from "../lib/avatarInitial";
import { formatHomeHeader } from "../lib/dateFormat";
import { useFloatingBarLayout } from "../lib/floatingBar";
import { groupHomeTasks, type HomeSection } from "../lib/groupHomeTasks";
import type { MainTabParamList, RootStackParamList } from "../types/navigation";
import type { TaskWithContext } from "../types/tasks";

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, "Tasks">,
  NativeStackScreenProps<RootStackParamList>
> & {
  email?: string;
};

const COMPLETED_KEY = "completed";

export function HomeScreen({ navigation, email }: Props) {
  const { openTasks, doneTasks, loadedAt, loading, error, refresh, complete, reopen, remove } =
    useAllTasks();
  const insets = useSafeAreaInsets();
  const { scrollClearance } = useFloatingBarLayout();
  const [mountedAt] = useState(() => new Date());
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = loadedAt ?? mountedAt;

  const openSections = useMemo(() => groupHomeTasks(openTasks, now), [openTasks, now]);

  // The Completed link is the header of a final section, so a long list stays
  // virtualized once it's expanded. SectionList draws the header of a section
  // with no rows, which is what keeps the link there when collapsed.
  const sections = useMemo<HomeSection[]>(() => {
    if (doneTasks.length === 0) return openSections;
    return [
      ...openSections,
      {
        key: COMPLETED_KEY,
        title: "Ολοκληρωμένες",
        tone: "default",
        data: completedExpanded ? doneTasks : [],
      },
    ];
  }, [openSections, doneTasks, completedExpanded]);

  const handleOpen = useCallback(
    (task: TaskWithContext) => navigation.navigate("NoteDetail", { id: task.noteId }),
    [navigation],
  );
  const handleToggle = useCallback(
    (task: TaskWithContext) => {
      if (task.status === "done") reopen(task.id);
      else complete(task);
    },
    [complete, reopen],
  );
  const handleDelete = useCallback(
    (task: TaskWithContext) => {
      remove(task);
    },
    [remove],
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
        onOpen={handleOpen}
        onToggle={handleToggle}
        onDelete={handleDelete}
      />
    ),
    [now, handleOpen, handleToggle, handleDelete],
  );

  const renderSectionHeader = ({ section }: { section: HomeSection }) =>
    section.key === COMPLETED_KEY ? (
      <CompletedLink
        count={doneTasks.length}
        expanded={completedExpanded}
        onPress={() => setCompletedExpanded((expanded) => !expanded)}
      />
    ) : (
      <HomeSectionLabel title={section.title} tone={section.tone} />
    );

  const { weekday, date } = formatHomeHeader(now);
  const sectionCount = (key: string) =>
    openSections.find((section) => section.key === key)?.data.length ?? 0;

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
        stickySectionHeadersEnabled={false}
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
              overdueCount={sectionCount("overdue")}
              todayCount={sectionCount("today")}
              totalCount={openTasks.length}
            />
            {emptyState}
          </>
        }
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
      />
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
});
