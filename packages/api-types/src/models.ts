import type {
  AssessmentType,
  CalendarEventType,
  GroupType,
  MembershipStatus,
  NoticePriority,
  UniversityRole,
} from './enums';

/** All ISO-8601 timestamps returned by the API are in UTC (trailing 'Z'). */
export type UtcTimestamp = string;

export interface UserDto {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  preferred_timezone: string;
  email_verified_at: UtcTimestamp | null;
  is_super_admin: boolean;
  created_at: UtcTimestamp;
}

export interface UniversityDto {
  id: string;
  code: string;
  slug: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  primary_domain: string | null;
  default_timezone: string;
  is_active: boolean;
  created_at: UtcTimestamp;
}

export interface UniversityMembershipDto {
  id: string;
  user_id: string;
  university_id: string;
  university?: Pick<UniversityDto, 'id' | 'code' | 'slug' | 'name' | 'short_name' | 'logo_url'>;
  role: UniversityRole;
  status: MembershipStatus;
  student_id: string | null;
  employee_id: string | null;
  department_id: string | null;
  program_id: string | null;
  batch_id: string | null;
  section_id: string | null;
  verified_at: UtcTimestamp | null;
  created_at: UtcTimestamp;
}

export interface DepartmentDto {
  id: string;
  university_id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface GroupDto {
  id: string;
  university_id: string;
  type: GroupType;
  name: string;
  description: string | null;
  is_read_only: boolean;
  member_count: number;
  last_message_at: UtcTimestamp | null;
  created_at: UtcTimestamp;
}

export interface MessageDto {
  id: string;
  university_id: string;
  group_id: string;
  sender_membership_id: string;
  reply_to_message_id: string | null;
  body: string | null;
  message_type: 'text' | 'file' | 'system' | 'notice_reference' | 'assessment_reference';
  is_pinned: boolean;
  edited_at: UtcTimestamp | null;
  deleted_at: UtcTimestamp | null;
  created_at: UtcTimestamp;
}

export interface NoticeDto {
  id: string;
  university_id: string;
  author_membership_id: string;
  title: string;
  body: string;
  priority: NoticePriority;
  scope_type: 'university' | 'department' | 'batch' | 'section' | 'course';
  scope_id: string | null;
  is_pinned: boolean;
  published_at: UtcTimestamp | null;
  expires_at: UtcTimestamp | null;
  created_at: UtcTimestamp;
}

export interface AssessmentDto {
  id: string;
  university_id: string;
  course_offering_id: string;
  type: AssessmentType;
  title: string;
  instructions: string | null;
  max_score: number | null;
  due_at: UtcTimestamp;
  late_submission_allowed: boolean;
  created_at: UtcTimestamp;
}

export interface CalendarEventDto {
  id: string;
  university_id: string;
  event_type: CalendarEventType;
  title: string;
  description: string | null;
  starts_at: UtcTimestamp;
  ends_at: UtcTimestamp | null;
  is_all_day: boolean;
  source_type: string | null;
  source_id: string | null;
}

export interface FileObjectDto {
  id: string;
  university_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  checksum_sha256: string;
  created_at: UtcTimestamp;
}
