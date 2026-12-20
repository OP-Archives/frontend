import { createArchiveClient } from '@op/core';
import Constants from 'expo-constants';

const apiBase =
  process.env.EXPO_PUBLIC_API_BASE ||
  (Constants.expoConfig?.extra?.apiBase as string | undefined) ||
  'https://archive.overpowered.tv/api/v1';

export const archiveClient = createArchiveClient({ baseUrl: apiBase });
