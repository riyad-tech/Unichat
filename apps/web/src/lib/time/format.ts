import { UNICHAT_CONFIG } from '@unichat/shared-config/constants';

export function formatUtcTimestamp(
  utcIsoString: string,
  timeZone: string = UNICHAT_CONFIG.defaultDisplayTimezone,
): string {
  const date = new Date(utcIsoString);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}
