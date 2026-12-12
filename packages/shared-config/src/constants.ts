export const UNICHAT_CONFIG = {
  apiPrefix: '/api/v1',
  storageTimezone: 'UTC',
  defaultDisplayTimezone: 'Asia/Dhaka',
  universityContextHeader: 'X-University-ID',
  requestIdHeader: 'X-Request-ID',
  idempotencyKeyHeader: 'Idempotency-Key',
  pagination: {
    defaultPerPage: 25,
    maxPerPage: 100,
    messagesPerPage: 50,
  },
  uploads: {
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB default limit
    allowedMimeGroups: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip',
    ],
  },
} as const;

export type UniChatConfig = typeof UNICHAT_CONFIG;
