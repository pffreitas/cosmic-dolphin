import { Link } from 'expo-router';
import { StyleSheet } from 'react-native';

import { AppShell } from '@/components/AppShell';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { space } from '@/constants/theme';

export default function NotFoundScreen() {
  return (
    <AppShell>
      <ThemedView style={styles.container}>
        <ThemedText type="title">This screen does not exist.</ThemedText>
        <Link href="/" style={styles.link}>
          <ThemedText type="link">Go to home screen!</ThemedText>
        </Link>
      </ThemedView>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.s5,
  },
  link: {
    marginTop: space.s4,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: space.s3,
  },
});
