import { View, Text, ScrollView, Switch, StyleSheet, Alert, Platform, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HomeSectionLabel } from '../components/HomeSectionLabel';
import { PressableScale } from '../components/PressableScale';
import { colors, spacing, type } from '../config/theme';
import { openSettingsLabel } from '../lib/openSettingsLabel';
import type { CalendarOption } from '../types/calendar';

type Props = {
  lockAvailable: boolean;
  lockEnabled: boolean;
  onSetLockEnabled: (enabled: boolean) => void;
  onSignOut: () => void;
  calendarLoading: boolean;
  calendarPermissionGranted: boolean;
  calendarCanAskAgain: boolean;
  calendars: CalendarOption[];
  selectedCalendarId: string | null;
  calendarRePickNeeded: boolean;
  onRequestCalendarPermission: () => void;
  onSelectCalendar: (id: string) => void;
  notificationLoading: boolean;
  notificationPermissionGranted: boolean;
  notificationCanAskAgain: boolean;
  onRequestNotificationPermission: () => void;
};

const ROW_MIN_HEIGHT = 44;
const CHECKMARK_SIZE = 20;
const CALENDAR_DOT_SIZE = 10;

export function SettingsScreen({
  lockAvailable,
  lockEnabled,
  onSetLockEnabled,
  onSignOut,
  calendarLoading,
  calendarPermissionGranted,
  calendarCanAskAgain,
  calendars,
  selectedCalendarId,
  calendarRePickNeeded,
  onRequestCalendarPermission,
  onSelectCalendar,
  notificationLoading,
  notificationPermissionGranted,
  notificationCanAskAgain,
  onRequestNotificationPermission,
}: Props) {
  const settingsLabel = openSettingsLabel();

  function handleSignOut() {
    Alert.alert('Αποσύνδεση;', undefined, [
      { text: 'Άκυρο', style: 'cancel' },
      { text: 'Αποσύνδεση', style: 'destructive', onPress: onSignOut },
    ]);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {lockAvailable && (
        <>
          <HomeSectionLabel title="Ασφάλεια" tone="default" />
          <View style={styles.rows}>
            <View style={[styles.rowTarget, styles.rowContent]}>
              <Text style={styles.rowLabel}>Face ID / Κωδικός</Text>
              <Switch
                accessibilityLabel="Κλείδωμα με Face ID ή κωδικό"
                value={lockEnabled}
                onValueChange={onSetLockEnabled}
                trackColor={{ false: colors.checkRing, true: colors.accent }}
                ios_backgroundColor={colors.checkRing}
              />
            </View>
          </View>
          <Text style={styles.hint}>
            Απαιτεί επαλήθευση κατά την επιστροφή στην εφαρμογή.
          </Text>
        </>
      )}

      <HomeSectionLabel title="Ημερολόγιο" tone="default" />

      {!calendarLoading && !calendarPermissionGranted && (
        <>
          {calendarCanAskAgain ? (
            <>
              <View style={styles.rows}>
                <ActionRow
                  label="Παραχώρηση πρόσβασης"
                  accessibilityLabel="Παραχώρηση πρόσβασης στο ημερολόγιο"
                  onPress={onRequestCalendarPermission}
                />
              </View>
              <Text style={styles.hint}>
                Χρειάζεται για να διαλέξεις πού αποθηκεύονται οι υπενθυμίσεις.
              </Text>
            </>
          ) : (
            <>
              <View style={styles.rows}>
                <ActionRow
                  label={settingsLabel}
                  accessibilityLabel={`${settingsLabel} για το ημερολόγιο`}
                  onPress={() => Linking.openSettings()}
                />
              </View>
              <Text style={styles.hint}>
                Η επιλογή ημερολογίου απαιτεί πλήρη πρόσβαση. Αν είχες επιλέξει
                «Προσθήκη συμβάντων μόνο», μετράει ως περιορισμένη πρόσβαση.
              </Text>
            </>
          )}
        </>
      )}

      {!calendarLoading && calendarPermissionGranted && (
        <>
          {calendarRePickNeeded && (
            <Text style={styles.warning}>
              Το προηγούμενο ημερολόγιο δεν είναι πια διαθέσιμο. Διάλεξε ένα νέο.
            </Text>
          )}
          {calendars.length === 0 ? (
            <Text style={styles.hint}>
              Δεν βρέθηκε ημερολόγιο με δυνατότητα εγγραφής.
            </Text>
          ) : (
            <View style={styles.rows}>
              {calendars.map((cal) => {
                const selected = cal.id === selectedCalendarId;
                return (
                  <PressableScale
                    key={cal.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${cal.title}, ${cal.accountName}`}
                    accessibilityState={{ selected }}
                    onPress={() => onSelectCalendar(cal.id)}
                    style={styles.rowTarget}
                    contentStyle={styles.rowContent}
                  >
                    <View style={styles.calendarRowMain}>
                      {/* Decorative: the calendar's own colour, not an app colour. */}
                      <View
                        testID="calendar-dot"
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        style={[styles.colorDot, { backgroundColor: cal.color }]}
                      />
                      <View style={styles.calendarText}>
                        <Text style={styles.rowLabel}>{cal.title}</Text>
                        <Text style={styles.calendarAccount}>{cal.accountName}</Text>
                      </View>
                    </View>
                    {selected && (
                      <Ionicons
                        name="checkmark"
                        size={CHECKMARK_SIZE}
                        color={colors.text}
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                      />
                    )}
                  </PressableScale>
                );
              })}
            </View>
          )}
        </>
      )}

      {Platform.OS === 'ios' && (
        <Text style={styles.hint}>
          Δεν βλέπεις το Google Calendar; Πρόσθεσε τον λογαριασμό Google στις
          Ρυθμίσεις iPhone → Εφαρμογές → Ημερολόγιο → Λογαριασμοί.
        </Text>
      )}

      <HomeSectionLabel title="Ειδοποιήσεις" tone="default" />

      {!notificationLoading && !notificationPermissionGranted && (
        <>
          {notificationCanAskAgain ? (
            <>
              <View style={styles.rows}>
                <ActionRow
                  label="Παραχώρηση πρόσβασης"
                  accessibilityLabel="Παραχώρηση πρόσβασης στις ειδοποιήσεις"
                  onPress={onRequestNotificationPermission}
                />
              </View>
              <Text style={styles.hint}>
                Χρειάζεται για να λαμβάνεις υπενθυμίσεις για τις προθεσμίες σου.
              </Text>
            </>
          ) : (
            <>
              <View style={styles.rows}>
                <ActionRow
                  label={settingsLabel}
                  accessibilityLabel={`${settingsLabel} για τις ειδοποιήσεις`}
                  onPress={() => Linking.openSettings()}
                />
              </View>
              <Text style={styles.hint}>
                {Platform.OS === 'android'
                  ? 'Χρειάζεται πρόσβαση ειδοποιήσεων από τις Ρυθμίσεις.'
                  : 'Χρειάζεται πρόσβαση ειδοποιήσεων από τις Ρυθμίσεις iPhone.'}
              </Text>
            </>
          )}
        </>
      )}

      {!notificationLoading && notificationPermissionGranted && (
        <View style={styles.rows}>
          <View style={[styles.rowTarget, styles.rowContent]}>
            <Text style={styles.statusText} accessibilityLabel="Ειδοποιήσεις ενεργές">
              Ενεργές
            </Text>
          </View>
        </View>
      )}

      <View style={[styles.rows, styles.signOutGroup]}>
        <ActionRow label="Αποσύνδεση" onPress={handleSignOut} destructive />
      </View>
    </ScrollView>
  );
}

// One full-width hairline action row, as NoteDetail's. Local to this screen.
function ActionRow({
  label,
  accessibilityLabel = label,
  onPress,
  destructive = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={styles.rowTarget}
      contentStyle={styles.rowContent}
    >
      <Text style={destructive ? styles.signOutText : styles.rowLabel}>{label}</Text>
    </PressableScale>
  );
}

// The hairlines follow NoteDetail's action rows: one above each group, one
// below every row. They stay on the unscaled hit area; only the contents scale.
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.listBottomInset,
  },
  rows: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowTarget: {
    minHeight: ROW_MIN_HEIGHT,
    justifyContent: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowLabel: {
    ...type.homeBody,
    color: colors.text,
    flexShrink: 1,
  },
  hint: {
    ...type.homeMeta,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  warning: {
    ...type.homeMeta,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  calendarRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  calendarText: {
    flexShrink: 1,
  },
  colorDot: {
    width: CALENDAR_DOT_SIZE,
    height: CALENDAR_DOT_SIZE,
    borderRadius: CALENDAR_DOT_SIZE / 2,
  },
  calendarAccount: {
    ...type.homeMeta,
    color: colors.textMuted,
  },
  statusText: {
    ...type.homeBody,
    color: colors.textSecondary,
  },
  signOutGroup: {
    marginTop: spacing.xl,
  },
  signOutText: {
    ...type.button,
    color: colors.overdue,
  },
});
