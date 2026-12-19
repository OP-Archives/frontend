import { createArchiveClient } from '@op/core';

export const archiveClient = createArchiveClient({ baseUrl: import.meta.env.VITE_API_BASE });
