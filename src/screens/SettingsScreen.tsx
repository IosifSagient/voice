import { View, Text, Pressable, ScrollView, Switch, StyleSheet, Alert, Platform, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HomeSectionLabel } from '../components/HomeSectionLabel';
import { colors, spacing, type } from '../config/theme';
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
// The existing pressed feedback; PressableScale replaces it in 4b.
const PRESSED_OPACITY = 0.72;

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
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Face ID / Κωδικός</Text>
              <Switch
                value={lockEnabled}
                onValueChange={onSetLockEnabled}
                trackColor={{ false: colors.checkRing, true: colors.text }}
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
                <Pressable
                  onPress={onRequestCalendarPermission}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <Text style={styles.rowLabel}>Παραχώρηση πρόσβασης</Text>
                </Pressable>
              </View>
              <Text style={styles.hint}>
                Χρειάζεται για να επιλέξετε πού αποθηκεύονται οι υπενθυμίσεις.
              </Text>
            </>
          ) : (
            <>
              <View style={styles.rows}>
                <Pressable
                  onPress={() => Linking.openSettings()}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <Text style={styles.rowLabel}>Άνοιγμα Ρυθμίσεων</Text>
                </Pressable>
              </View>
              <Text style={styles.hint}>
                Η επιλογή ημερολογίου απαιτεί πλήρη πρόσβαση. Αν είχατε επιλέξει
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
              Το προηγούμενο ημερολόγιο δεν είναι πια διαθέσιμο. Επιλέξτε ένα νέο.
            </Text>
          )}
          {calendars.length === 0 ? (
            <Text style={styles.hint}>
              Δεν βρέθηκε ημερολόγιο με δυνατότητα εγγραφής.
            </Text>
          ) : (
            <View style={styles.rows}>
              {calendars.map((cal) => (
                <Pressable
                  key={cal.id}
                  onPress={() => onSelectCalendar(cal.id)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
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
                  {cal.id === selectedCalendarId && (
                    <Ionicons name="checkmark" size={CHECKMARK_SIZE} color={colors.text} />
                  )}
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}

      {Platform.OS === 'ios' && (
        <Pressable onPress={() => Linking.openURL('app-settings:')}>
          <Text style={styles.hint}>
            Δεν βλέπετε το Google Calendar; Προσθέστε τον λογαριασμό Google στις
            Ρυθμίσεις iOS → Εφαρμογές → Ημερολόγιο → Λογαριασμοί.
          </Text>
        </Pressable>
      )}

      <HomeSectionLabel title="Ειδοποιήσεις" tone="default" />

      {!notificationLoading && !notificationPermissionGranted && (
        <>
          {notificationCanAskAgain ? (
            <>
              <View style={styles.rows}>
                <Pressable
                  onPress={onRequestNotificationPermission}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <Text style={styles.rowLabel}>Παραχώρηση πρόσβασης</Text>
                </Pressable>
              </View>
              <Text style={styles.hint}>
                Χρειάζεται για να λαμβάνετε υπενθυμίσεις για τις προθεσμίες σας.
              </Text>
            </>
          ) : (
            <>
              <View style={styles.rows}>
                <Pressable
                  onPress={() => Linking.openSettings()}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <Text style={styles.rowLabel}>Άνοιγμα Ρυθμίσεων</Text>
                </Pressable>
              </View>
              <Text style={styles.hint}>
                Χρειάζεται πρόσβαση ειδοποιήσεων από τις Ρυθμίσεις της συσκευής.
              </Text>
            </>
          )}
        </>
      )}

      {!notificationLoading && notificationPermissionGranted && (
        <View style={styles.rows}>
          <View style={styles.row}>
            <Text style={styles.statusText}>Ενεργές</Text>
          </View>
        </View>
      )}

      <View style={[styles.rows, styles.signOutGroup]}>
        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        >
          <Text style={styles.signOutText}>Αποσύνδεση</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

// The hairlines follow NoteDetail's action rows: one above each group, one
// below every row.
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
  row: {
    minHeight: ROW_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: { opacity: PRESSED_OPACITY },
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
