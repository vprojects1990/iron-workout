import { StyleSheet, SectionList, View as RNView } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Text, View, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui';
import { Typography, FontFamilies } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import changelog from '@/constants/changelog.generated.json';

type ChangeItem = { text: string; sub: string[] };
type ChangeGroup = { title: string; items: ChangeItem[] };
export type ChangeVersion = { version: string; date: string | null; groups: ChangeGroup[] };

/** "2026-11-29" → "29 Nov 2026", read as a local date (not UTC midnight). */
export function formatReleaseDate(iso: string | null): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface ChangeLogScreenProps {
  /** For tests; the app uses the list generated from CHANGELOG.md. */
  versions?: ChangeVersion[];
  installedVersion?: string;
}

export default function ChangeLogScreen({
  versions = changelog as ChangeVersion[],
  installedVersion = Constants.expoConfig?.version,
}: ChangeLogScreenProps) {
  const colors = useColors();
  const router = useRouter();

  const sections = versions.map(v => ({ ...v, data: [v.groups] }));

  return (
    <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
      <SheetHeader title="Change Log" right={{ label: 'Done', onPress: () => router.back(), emphasis: true }} />
      <SectionList
        sections={sections}
        keyExtractor={(_, index) => String(index)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.listContent}
        renderSectionHeader={({ section }) => {
          const date = formatReleaseDate(section.date);
          const installed = section.version === installedVersion;
          return (
            <RNView
              style={styles.versionHeader}
              accessible
              accessibilityRole="header"
              accessibilityLabel={`Version ${section.version}${date ? `, ${date}` : ''}${installed ? ', installed' : ''}`}
            >
              <Text style={[styles.version, { color: colors.text }]}>{section.version}</Text>
              {date ? <Text style={[styles.date, { color: colors.textSecondary }]}>{date}</Text> : null}
              {installed ? (
                <RNView style={[styles.tag, { backgroundColor: colors.fillTertiary }]} testID="installed-tag">
                  <Text style={[styles.tagText, { color: colors.textSecondary }]}>Installed</Text>
                </RNView>
              ) : null}
            </RNView>
          );
        }}
        renderItem={({ item: groups }) => (
          <RNView style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
            {groups.map((group, gi) => (
              <RNView key={group.title} style={[styles.group, gi > 0 && styles.groupGap]}>
                <Text style={[styles.groupTitle, { color: colors.textSecondary }]}>{group.title.toUpperCase()}</Text>
                {group.items.map((item, ii) => (
                  <RNView key={ii}>
                    <RNView style={styles.bulletRow}>
                      <Text style={[styles.bullet, { color: colors.textTertiary }]}>•</Text>
                      <Text style={[styles.itemText, { color: colors.text }]}>{item.text}</Text>
                    </RNView>
                    {item.sub.map((sub, si) => (
                      <RNView key={si} style={[styles.bulletRow, styles.subRow]}>
                        <Text style={[styles.bullet, { color: colors.textTertiary }]}>◦</Text>
                        <Text style={[styles.subText, { color: colors.textSecondary }]}>{sub}</Text>
                      </RNView>
                    ))}
                  </RNView>
                ))}
              </RNView>
            ))}
          </RNView>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  versionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.xs,
  },
  version: {
    ...Typography.headline,
    fontFamily: FontFamilies.mono,
  },
  date: {
    ...Typography.footnote,
    flexShrink: 1,
  },
  tag: {
    alignSelf: 'center',
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
  },
  tagText: {
    ...Typography.caption1,
    fontWeight: '600',
  },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.lg,
  },
  group: {
    gap: Spacing.xs,
  },
  groupGap: {
    marginTop: Spacing.lg,
  },
  groupTitle: {
    ...Typography.caption1,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  subRow: {
    paddingLeft: Spacing.lg,
    marginTop: Spacing.xxs,
  },
  bullet: {
    ...Typography.body,
  },
  itemText: {
    ...Typography.body,
    flex: 1,
  },
  subText: {
    ...Typography.subhead,
    flex: 1,
  },
});
