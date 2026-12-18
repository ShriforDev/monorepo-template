import { isProblem } from '@repo/api-client';
import { Stack, useTheme } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/lib/api';

type Health =
  | { state: 'loading' }
  | { state: 'ok' }
  | { state: 'error'; message: string; traceId?: string };

export default function HomeScreen() {
  const { colors } = useTheme();
  const [health, setHealth] = useState<Health>({ state: 'loading' });

  useEffect(() => {
    api
      .GET('/health')
      .then(({ data, error }) => {
        if (data) setHealth({ state: 'ok' });
        else if (isProblem(error)) setHealth({ state: 'error', message: error.title, traceId: error.traceId });
        else setHealth({ state: 'error', message: 'Unexpected response' });
      })
      .catch(() => setHealth({ state: 'error', message: 'API unreachable' }));
  }, []);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Mobile app' }} />
      <Text style={[styles.text, { color: colors.text }]}>API: {process.env.EXPO_PUBLIC_API_URL}</Text>
      {health.state === 'loading' && <Text style={[styles.text, { color: colors.text }]}>Checking API health…</Text>}
      {health.state === 'ok' && <Text style={[styles.text, styles.ok]}>API is healthy</Text>}
      {health.state === 'error' && (
        <Text style={[styles.text, styles.error]}>
          {health.message}
          {health.traceId ? ` · ref ${health.traceId}` : ''}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, gap: 12 },
  text: { fontSize: 16 },
  ok: { color: '#15803d' },
  error: { color: '#b91c1c' },
});
