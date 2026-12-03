import { StyleSheet, ScrollView, Pressable, Alert, View as RNView } from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { Text, View, useColors } from '@/components/Themed';
import { Button, Card, SheetHeader } from '@/components/ui';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import {
  ErrorLogEntry,
  readErrorLog,
  clearErrorLog,
  shareErrorLog,
  logError,
} from '@/utils/errorLog';

function formatTime(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function ErrorLogScreen() {
  const colors = useColors();
  const router = useRouter();
  const [entries, setEntries] = useState<ErrorLogEntry[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [sharing, setSharing] = useState(false);

  const reload = useCallback(() => {
    setEntries(readErrorLog());
    setExpanded(new Set());
  }, []);

  useFocusEffect(reload);

  const toggle = (index: number) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      await shareErrorLog();
    } catch (e) {
      logError('share-error-log', e);
      Alert.alert('Couldn’t share the log', 'Please try again.');
    } finally {
      setSharing(false);
    }
  };

  const handleClear = () => {
    Alert.alert('Clear the error log?', 'All recorded errors will be deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: () => {
          try {
            clearErrorLog();
          } catch (e) {
            logError('clear-error-log', e);
          }
          reload();
        },
      },
    ]);
  };

  const hasEntries = entries.length > 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
      <SheetHeader
        title="Error Log"
        left={hasEntries ? { label: 'Clear', onPress: handleClear } : undefined}
        right={{ label: 'Done', onPress: () => router.back(), emphasis: true }}
      />

      <ScrollView
        contentContainerStyle={[styles.listContent, !hasEntries && styles.listEmpty]}
      >
        {hasEntries ? (
          <>
            <Button
              title="Share Log"
              variant="outline"
              onPress={() => void handleShare()}
              loading={sharing}
              style={styles.shareButton}
            />
            <Card variant="filled" padding="none" style={styles.group}>
              {entries.map((item, index) => {
                const open = expanded.has(index);
                const expandable = !!item.stack;
                return (
                  <RNView key={`${item.ts}-${item.source}-${index}`}>
                    {index > 0 ? (
                      <RNView style={[styles.separator, { backgroundColor: colors.separator }]} />
                    ) : null}
                    <Pressable
                      onPress={() => toggle(index)}
                      disabled={!expandable}
                      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.fillPrimary }]}
                      accessibilityRole={expandable ? 'button' : undefined}
                      accessibilityState={expandable ? { expanded: open } : undefined}
                      accessibilityHint={expandable ? 'Shows the stack trace' : undefined}
                    >
                      <RNView style={styles.rowTop}>
                        <Text style={[styles.source, { color: item.fatal ? colors.error : colors.textSecondary }]}>
                          {item.source}
                          {item.fatal ? ' · fatal' : ''}
                        </Text>
                        <Text style={[styles.time, { color: colors.textTertiary }]}>{formatTime(item.ts)}</Text>
                      </RNView>
                      <Text
                        style={[styles.message, { color: item.level === 'info' ? colors.textSecondary : colors.text }]}
                        numberOfLines={open ? undefined : 3}
                      >
                        {item.name !== 'Error' && item.level !== 'info' ? `${item.name}: ` : ''}
                        {item.message}
                      </Text>
                      {open && item.stack ? (
                        <Text style={[styles.stack, { color: colors.textSecondary }]} selectable>
                          {item.stack}
                        </Text>
                      ) : null}
                      {open && typeof item.extra?.componentStack === 'string' ? (
                        <Text style={[styles.stack, { color: colors.textSecondary }]} selectable>
                          {item.extra.componentStack.trim()}
                        </Text>
                      ) : null}
                      <Text style={[styles.version, { color: colors.textTertiary }]}>v{item.appVersion}</Text>
                    </Pressable>
                  </RNView>
                );
              })}
            </Card>
          </>
        ) : (
          <RNView style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No errors recorded</Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              Anything that goes wrong in the app is saved here so it can be looked into later.
            </Text>
          </RNView>
        )}
        <Text style={[styles.footnote, { color: colors.textSecondary }]}>
          Crashes inside iOS itself (before the app’s code runs) aren’t recorded here. iOS keeps those in
          Settings → Privacy & Security → Analytics & Improvements → Analytics Data, named “IronWorkout”.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: Spacing.lg,
    paddingTop: Spacing.xl,
  },
  listEmpty: {
    flexGrow: 1,
  },
  shareButton: {
    marginBottom: Spacing.lg,
  },
  group: {
    borderRadius: Radius.large,
    overflow: 'hidden',
  },
  row: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: Spacing.md,
  },
  source: {
    ...Typography.footnote,
    fontWeight: '600',
    flexShrink: 1,
  },
  time: {
    ...Typography.caption1,
  },
  message: {
    ...Typography.subhead,
  },
  stack: {
    ...Typography.caption2,
    fontFamily: 'SpaceMono',
    marginTop: Spacing.xs,
  },
  version: {
    ...Typography.caption2,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.lg,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyTitle: {
    ...Typography.headline,
  },
  emptyBody: {
    ...Typography.subhead,
    textAlign: 'center',
  },
  footnote: {
    ...Typography.footnote,
    marginTop: Spacing.lg,
    marginHorizontal: Spacing.sm,
  },
});
