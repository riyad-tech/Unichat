export interface ApiMeta {
  request_id: string;
  timestamp_utc: string;
  api_version: 'v1';
  university_id?: string | null;
}

export interface ApiResponse<T> {
  success: true;
  message: string;
  data: T;
  meta: ApiMeta;
}

export interface OffsetPaginationMeta {
  type: 'offset';
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  has_more: boolean;
}

export interface CursorPaginationMeta {
  type: 'cursor';
  per_page: number;
  next_cursor: string | null;
  prev_cursor: string | null;
  has_more: boolean;
}

export interface PaginatedResponse<T, P = OffsetPaginationMeta | CursorPaginationMeta> {
  success: true;
  message: string;
  data: T[];
  pagination: P;
  meta: ApiMeta;
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorDetail;
  meta: ApiMeta;
}
