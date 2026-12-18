import { createApiClient } from '@repo/api-client';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const baseUrl = process.env.EXPO_PUBLIC_API_URL;
// Fail fast: a missing API URL is a build mistake, not something to recover from.
if (!baseUrl) throw new Error('EXPO_PUBLIC_API_URL is not set. See .env.example.');

export const api = createApiClient({
  baseUrl,
  platform: Platform.OS === 'ios' ? 'ios' : 'android',
  version: Constants.expoConfig?.version ?? '0.0.0',
});
