import { Stack, useRouter } from 'expo-router';
import { StyleSheet, Pressable } from 'react-native';

import { Text, View, useColors } from '@/components/Themed';
import { Spacing } from '@/constants/Spacing';

export default function NotFoundScreen() {
  const router = useRouter();
  const colors = useColors();

  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen doesn't exist.</Text>

        <Pressable onPress={() => router.replace('/(tabs)' as any)} style={({ pressed }) => [styles.link, pressed && { opacity: 0.5 }]}>
          <Text style={[styles.linkText, { color: colors.primary }]}>Go to home screen!</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
  },
});
