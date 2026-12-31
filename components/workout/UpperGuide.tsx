import React, { useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, View, type ViewProps } from 'react-native';
import { requireNativeViewManager, requireOptionalNativeModule } from 'expo-modules-core';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { SheetHeader } from '@/components/ui/SheetHeader';
import { Typography } from '@/constants/Typography';
import { upperGuide } from '@/utils/upperGuides';

type PlayerProps = ViewProps & {
  clip: string;
  playing: boolean;
  rate: number;
  onLoaded: () => void;
  onFailure: () => void;
};
const Player =
  Platform.OS === 'ios' &&
  parseInt(String(Platform.Version), 10) >= 18 &&
  requireOptionalNativeModule('IronGuides')
    ? requireNativeViewManager<PlayerProps>('IronGuides')
    : null;

export function UpperGuide({ id, name, children }: { id: string; name: string; children?: React.ReactNode }) {
  const c = useColors();
  const guide = upperGuide(id, name);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (!guide || !Player) return <>{children}</>;
  const [clip, title] = guide;
  const close = () => setOpen(false);
  const control = {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: c.card,
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'View demonstration for ' + name}
        onPress={() => {
          setPlaying(true);
          setSlow(false);
          setStatus('loading');
          setOpen(true);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        hitSlop={5}
      >
        {children && <View style={{ flexShrink: 1 }}>{children}</View>}
        <Ionicons name="play-circle-outline" size={21} color={c.tint} />
        {!children && <Text style={[Typography.headline, { color: c.tint }]}>View demonstration</Text>}
      </Pressable>
      {open && (
        <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
          <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
            <SheetHeader title="Exercise guide" right={{ label: 'Done', onPress: close }} />
            <View style={{ flex: 1, padding: 16, paddingBottom: 36, gap: 14 }}>
              <Text style={Typography.title3}>{name}</Text>
              <Text style={[Typography.subhead, { color: c.textSecondary }]}>Example · {title}</Text>
              <View
                style={{
                  flex: 1,
                  borderRadius: 18,
                  overflow: 'hidden',
                  backgroundColor: c.card,
                  justifyContent: 'center',
                }}
              >
                {status === 'failed' ? (
                  <Text style={{ padding: 20 }}>
                    This demonstration could not load. Close the guide and try again.
                  </Text>
                ) : (
                  <Player
                    style={{ flex: 1 }}
                    clip={clip}
                    playing={playing}
                    rate={slow ? 0.5 : 1}
                    onLoaded={() => setStatus('ready')}
                    onFailure={() => setStatus('failed')}
                  />
                )}
                {status === 'loading' && (
                  <ActivityIndicator style={{ position: 'absolute', alignSelf: 'center' }} color={c.tint} />
                )}
              </View>
              <Text style={[Typography.footnote, { textAlign: 'center', color: c.textSecondary }]}>
                Drag to rotate · Pinch to zoom · Tap a muscle
              </Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Pressable accessibilityRole="button" style={control} onPress={() => setPlaying(!playing)}>
                  <Text style={[Typography.headline, { color: c.tint }]}>{playing ? 'Pause' : 'Play'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={control} onPress={() => setSlow(!slow)}>
                  <Text style={[Typography.headline, { color: c.tint }]}>
                    {slow ? 'Speed · 0.5×' : 'Speed · 1×'}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}
