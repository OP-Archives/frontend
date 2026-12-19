import { createArchiveClient } from '@op/core';
import Constants from 'expo-constants';

const apiBase = process.env.EXPO_PUBLIC_API_BASE ?? (Constants.expoConfig?.extra?.apiBase as string | undefined) ?? '';

export const archiveClient = createArchiveClient({ baseUrl: apiBase });
