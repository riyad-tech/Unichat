import type { CountdownStatus } from '@/lib/time/countdown';

export interface PublicUniversity {
  id: string;
  code: string;
  slug: string;
  name: string;
  short_name: string | null;
  default_timezone: string;
  student_id_pattern: string | null;
}

export interface CatalogProgram {
  id: string;
  university_id: string;
  department_id: string;
  code: string;
  name: string;
  degree_level: string;
  duration_years: number;
}

export interface CatalogDepartment {
  id: string;
  university_id: string;
  code: string;
  name: string;
  short_name: string | null;
  programs: CatalogProgram[];
}

export interface AcademicGroup {
  id: string;
  university_id: string;
  type: string;
  name: string;
  slug: string | null;
  description: string | null;
  join_policy: string;
  is_read_only: boolean;
  is_private: boolean;
  member_count: number;
  department?: {
    id: string;
    code: string;
    name: string;
  } | null;
  course_offering?: {
    id: string;
    course?: {
      id: string;
      code: string;
      title: string;
    } | null;
  } | null;
  conversation?: {
    id: string;
    group_id: string | null;
    type: string;
  } | null;
}

export interface PresenceSnapshot {
  status: 'online' | 'away' | 'offline' | string;
  is_online: boolean;
  last_seen_at: string | null;
  last_seen_label: string;
  availability_status: string;
  active_connections: number;
  hidden_by_privacy?: boolean;
}

export interface SharedCourseContext {
  code: string | null;
  title: string | null;
  section_code: string;
  offering_id?: string;
  room_code?: string | null;
}

export interface ConversationParticipantSummary {
  membership_id: string;
  user_id?: string;
  name: string | null;
  avatar_file_id: string | null;
  role?: string;
  department?: {
    id: string;
    code: string;
    name: string;
    short_name?: string | null;
  } | null;
  designation?: string | null;
  student_id?: string | null;
  batch_code?: string | null;
  section_code?: string | null;
  shared_courses?: SharedCourseContext[];
  presence?: PresenceSnapshot | null;
}

export interface ConversationSummary {
  conversation_id: string;
  type: 'direct' | 'group';
  group: {
    id: string;
    name: string;
    type: string;
    slug: string | null;
    avatar_file_id: string | null;
    is_read_only: boolean;
    member_count: number;
  } | null;
  participants: ConversationParticipantSummary[];
  unread_count: number;
  is_muted: boolean;
  is_pinned: boolean;
  is_archived?: boolean;
  last_read_message_id: string | null;
  last_message: {
    id: string;
    message_type: string;
    body: string | null;
    sender_membership_id: string;
    created_at: string;
  } | null;
  last_message_at: string | null;
}

export interface ChatAttachment {
  id: string;
  file_object_id: string;
  file_object?: {
    id: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
  } | null;
}

export interface ChatReaction {
  id: string;
  message_id: string;
  membership_id: string;
  emoji: string;
  membership?: {
    id: string;
    user?: {
      id: string;
      name: string;
    } | null;
  } | null;
}

export interface ReactionSummaryItem {
  emoji: string;
  count: number;
  membership_ids: string[];
  users: Array<{ membership_id: string; name: string | null }>;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_membership_id: string;
  message_type: string;
  body: string | null;
  metadata_json?: Record<string, unknown> | null;
  reply_to_message_id: string | null;
  is_pinned: boolean;
  edited_at: string | null;
  created_at: string;
  read_receipts_count?: number;
  sender?: {
    id: string;
    primary_role?: { id: string; slug: string } | null;
    user?: {
      id: string;
      name: string;
      avatar_file_id: string | null;
    } | null;
  } | null;
  reply_to?: {
    id: string;
    sender_membership_id: string;
    body: string | null;
    message_type: string;
    sender?: {
      user?: { id: string; name: string } | null;
    } | null;
  } | null;
  attachments?: ChatAttachment[];
  reactions?: ChatReaction[];
  reactions_summary?: ReactionSummaryItem[];
}

export interface AuthorizedContactTeacher {
  membership_id: string;
  user_id: string;
  name: string | null;
  avatar_file_id: string | null;
  role: string;
  designation: string | null;
  office_room: string | null;
  office_hours: Record<string, unknown> | null;
  department: { id: string; code: string; name: string; short_name?: string | null } | null;
  courses: SharedCourseContext[];
  conversation_id: string | null;
  presence: PresenceSnapshot | null;
}

export interface ConversationProfileResponse {
  type: 'direct' | 'group';
  conversation_id: string;
  preferences: {
    is_pinned: boolean;
    is_muted: boolean;
    is_archived: boolean;
  };
  peer?: {
    membership_id: string;
    user_id: string;
    name: string | null;
    avatar_file_id: string | null;
    role: string;
    university?: { id: string; code: string; name: string; short_name: string | null } | null;
    presence: PresenceSnapshot | null;
    availability_status: string;
    shared_courses: SharedCourseContext[];
    is_blocked_by_me: boolean;
    has_blocked_me: boolean;
    teacher?: {
      designation: string;
      department: { id: string; code: string; name: string; short_name: string | null } | null;
      office_room: string | null;
      office_hours: Record<string, unknown> | null;
      specialization: string | null;
      official_email: string | null;
      courses_taught: SharedCourseContext[];
    };
    student?: {
      department: { id: string; code: string; name: string; short_name: string | null } | null;
      program: { id: string; code: string; name: string } | null;
      batch_code: string | null;
      section_code: string | null;
      student_id: string | null;
      academic_status: string;
    };
  };
  group?: {
    id: string;
    name: string;
    type: string;
    description: string | null;
    is_read_only: boolean;
    member_count: number;
    department?: { id: string; code: string; name: string } | null;
    course?: { id: string; code: string; title: string } | null;
  };
  members?: Array<{
    membership_id: string;
    name: string | null;
    role: string;
    presence: PresenceSnapshot | null;
  }>;
  shared_attachments: Array<{
    id: string;
    message_id: string;
    file_object_id: string;
    original_name: string | null;
    mime_type: string | null;
    size_bytes: number | null;
    created_at: string | null;
  }>;
}

export interface RoutineEntryItem {
  id: string;
  academic_routine_id: string;
  routine_title: string | null;
  semester: { id: string; code: string; name: string } | null;
  course_offering_id: string;
  course: { id: string; code: string; title: string; credits?: number } | null;
  section_code: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  start_minutes: number;
  end_minutes: number;
  duration_minutes: number;
  room_number: string;
  building: string | null;
  entry_type: string;
  notes: string | null;
  teacher: {
    membership_id: string;
    name: string | null;
    designation: string | null;
    office_room: string | null;
  };
  remaining_minutes?: number;
  starts_in_minutes?: number;
  day_offset?: number;
}

export interface RoutineBreakItem {
  after_entry_id: string;
  before_entry_id: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
}

export interface RoutineTimetableResponse {
  display_timezone: string;
  server_now_utc: string;
  today_day: string;
  current_time_local: string;
  current_class: RoutineEntryItem | null;
  next_class: RoutineEntryItem | null;
  today_classes: RoutineEntryItem[];
  weekly_grid: Record<string, RoutineEntryItem[]>;
  breaks_by_day: Record<string, RoutineBreakItem[]>;
  total_classes: number;
  entries: RoutineEntryItem[];
}

export interface NoticeAttachment {
  id: string;
  file_object_id: string;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

export interface NoticeCenterItem {
  id: string;
  title: string;
  body: string;
  notice_type: string;
  priority: string;
  status: string;
  is_pinned: boolean;
  requires_acknowledgement: boolean;
  course: {
    id: string;
    code: string;
    title: string;
  } | null;
  teacher: {
    membership_id: string;
    name: string | null;
  };
  source_groups: Array<{
    id: string;
    name: string;
    type: string;
  }>;
  published_at: string | null;
  deadline_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  attachments: NoticeAttachment[];
  countdown: {
    status: CountdownStatus;
    remaining_seconds: number | null;
    server_now_utc?: string;
    deadline_utc?: string | null;
    deadline_display?: string | null;
    display_timezone?: string;
  };
  user_state: {
    is_read: boolean;
    read_at: string | null;
    is_saved: boolean;
    saved_at: string | null;
    is_acknowledged: boolean;
    acknowledged_at: string | null;
    is_completed: boolean;
    completed_at: string | null;
  };
}

export interface PlannerEventItem {
  id: string;
  source_kind: 'academic' | 'personal';
  event_type: string;
  title: string;
  description: string | null;
  location: string | null;
  is_all_day: boolean;
  is_completed: boolean;
  is_saved: boolean;
  is_overdue: boolean;
  local_date: string;
  starts_at_utc: string;
  ends_at_utc: string | null;
  display_timezone: string;
  starts_at_display: string;
  ends_at_display: string | null;
  has_conflict?: boolean;
  conflicting_event_ids?: string[];
  source_type?: string | null;
  source_id?: string | null;
  category?: string;
  color_hex?: string;
  group?: { id: string; name: string; type: string } | null;
  course?: { id: string; code: string; title: string } | null;
  countdown: {
    status: CountdownStatus;
    remaining_seconds: number;
    server_now_utc: string;
  };
}

export interface ScheduleConflict {
  event_a_id: string;
  event_a_title: string;
  event_b_id: string;
  event_b_title: string;
  overlap_start_utc: string;
  overlap_end_utc: string;
  overlap_minutes: number;
}

export interface PlannerViewResponse {
  view: 'monthly' | 'weekly' | 'daily' | 'agenda';
  display_timezone: string;
  anchor_date: string;
  range: {
    from_utc: string;
    to_utc: string;
  };
  summary: {
    total: number;
    upcoming_count: number;
    overdue_count: number;
    completed_count: number;
    saved_count: number;
    conflict_count: number;
  };
  conflicts: ScheduleConflict[];
  days: Record<string, PlannerEventItem[]>;
  events: PlannerEventItem[];
}

export interface ReminderPreference {
  default_offsets_minutes: number[];
  default_channel: 'push' | 'in_app' | 'email';
  reminders_enabled: boolean;
}

export interface UserNotificationItem {
  id: string;
  university_id: string | null;
  category: string;
  notification_type: string;
  title: string;
  body: string;
  data_json: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreferenceItem {
  scope_key: string;
  category: string;
  in_app_enabled: boolean;
  push_enabled: boolean;
  email_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

export interface ActiveSessionItem {
  id: number;
  name: string;
  abilities: string[];
  is_current: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string | null;
}

export interface RegisteredDeviceItem {
  id: string;
  platform: string;
  device_name: string | null;
  device_identifier: string | null;
  app_version: string | null;
  is_active: boolean;
  last_seen_at: string | null;
  revoked_at: string | null;
}
