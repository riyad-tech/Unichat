import type { ApiResponse, PaginatedResponse } from '@unichat/api-types';
import type {
  AcademicGroup,
  ActiveSessionItem,
  AuthorizedContactTeacher,
  ChatMessage,
  ConversationProfileResponse,
  ConversationSummary,
  NoticeCenterItem,
  NotificationPreferenceItem,
  PlannerEventItem,
  PlannerViewResponse,
  ReactionSummaryItem,
  RegisteredDeviceItem,
  RoutineEntryItem,
  RoutineTimetableResponse,
  UserNotificationItem,
} from './types';
import type { ApiRequestOptions } from './client';

export const DEMO_WEB_TOKEN = 'unichat-demo-student-token';
const UNIV_ID = '01JDIU00000000000000000001';
const STUDENT_USER_ID = '01JUSR00000000000000000001';
const STUDENT_MEM_ID = '01JMEM00000000000000000001';
const TEACHER_1_MEM_ID = '01JMEM00000000000000000002';
const TEACHER_2_MEM_ID = '01JMEM00000000000000000003';
const PEER_MEM_ID = '01JMEM00000000000000000004';
const CR_MEM_ID = '01JMEM00000000000000000005';

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3600_000).toISOString();
}

function minsAgo(m: number): string {
  return new Date(Date.now() - m * 60_000).toISOString();
}

function dhakaDateStr(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${day}`;
}

function dhakaTodayDayName(): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    weekday: 'long',
  })
    .format(new Date())
    .toLowerCase();
}

function dhakaCurrentTimeHHMM(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const h = parts.find((p) => p.type === 'hour')?.value ?? '10';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

function ok<T>(data: T, message = 'OK'): ApiResponse<T> {
  return {
    success: true,
    message,
    data,
    meta: {
      request_id: `demo-${Date.now()}`,
      timestamp_utc: new Date().toISOString(),
      api_version: 'v1',
    },
  };
}

function okPaginated<T>(items: T[]): ApiResponse<T[]> {
  const paginated: PaginatedResponse<T> = {
    success: true,
    message: 'OK',
    data: items,
    pagination: {
      type: 'offset',
      current_page: 1,
      per_page: 50,
      total: items.length,
      last_page: 1,
      has_more: false,
    },
    meta: {
      request_id: `demo-${Date.now()}`,
      timestamp_utc: new Date().toISOString(),
      api_version: 'v1',
    },
  };
  return paginated as unknown as ApiResponse<T[]>;
}

function parseBody(body: ApiRequestOptions['body']): Record<string, unknown> {
  if (!body) return {};
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const out: Record<string, unknown> = {};
    const files: Array<{ name: string; type: string; size: number }> = [];
    body.forEach((v, k) => {
      if (typeof File !== 'undefined' && v instanceof File) {
        files.push({ name: v.name, type: v.type || 'application/octet-stream', size: v.size });
      } else {
        out[k] = v;
      }
    });
    if (files.length > 0) out._files = files;
    return out;
  }
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return body as Record<string, unknown>;
}

interface StudentTaskState {
  id: string;
  course_offering_id: string;
  task_type: string;
  title: string;
  instructions: string | null;
  max_score: string | null;
  weight_percentage: string | null;
  published_at: string | null;
  due_at: string | null;
  late_submission_allowed: boolean;
  late_cutoff_at: string | null;
  status: string;
  student_status: 'pending' | 'submitted' | 'graded';
  is_overdue: boolean;
  can_submit: boolean;
  course_offering: {
    id: string | null;
    section_code: string | null;
    course: { id: string; code: string; title: string } | null;
    teacher_name: string | null;
  };
  latest_submission: {
    id: string;
    attempt_number: number;
    submission_text: string | null;
    status: string;
    is_late: boolean;
    submitted_at: string | null;
    score: string | null;
    feedback: string | null;
    graded_at: string | null;
    graded_by: string | null;
    files: Array<{
      id: string;
      file_object_id: string;
      original_name: string | null;
      mime_type: string | null;
      size_bytes: number | null;
    }>;
  } | null;
  attempts_count: number;
  submissions: Array<{
    id: string;
    attempt_number: number;
    submission_text: string | null;
    status: string;
    is_late: boolean;
    submitted_at: string | null;
    score: string | null;
    feedback: string | null;
    graded_at: string | null;
    graded_by: string | null;
    files: Array<{
      id: string;
      file_object_id: string;
      original_name: string | null;
      mime_type: string | null;
      size_bytes: number | null;
    }>;
  }>;
}

interface DemoState {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    status: string;
    is_super_admin: boolean;
    preferred_timezone: string;
    email_verified_at: string;
    last_login_at: string;
  };
  privacy: {
    last_seen_visibility: 'everyone' | 'university' | 'nobody';
    availability_status: 'available' | 'in_class' | 'office_hours' | 'busy';
  };
  conversations: ConversationSummary[];
  messagesByConv: Record<string, ChatMessage[]>;
  groups: AcademicGroup[];
  joinedGroupIds: Set<string>;
  notices: NoticeCenterItem[];
  tasks: StudentTaskState[];
  notifications: UserNotificationItem[];
  personalEvents: PlannerEventItem[];
  reminderPrefs: {
    default_offsets_minutes: number[];
    default_channel: 'push' | 'in_app' | 'email';
    reminders_enabled: boolean;
  };
  notifPrefs: NotificationPreferenceItem[];
  sessions: ActiveSessionItem[];
  devices: RegisteredDeviceItem[];
  blockedIds: Set<string>;
}

let cachedState: DemoState | null = null;

function createInitialState(): DemoState {
  const nowIso = new Date().toISOString();

  const conversations: ConversationSummary[] = [
    {
      conversation_id: 'conv-teacher-1',
      type: 'direct',
      group: null,
      participants: [
        {
          membership_id: TEACHER_1_MEM_ID,
          user_id: '01JUSR00000000000000000002',
          name: 'Dr. Farhana Rahman',
          avatar_file_id: null,
          role: 'teacher',
          department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
          designation: 'Associate Professor',
          shared_courses: [
            { code: 'CSE331', title: 'Database Management Systems', section_code: '61_B', offering_id: 'off-cse331', room_code: 'AB4-502' },
          ],
          presence: {
            status: 'online',
            is_online: true,
            last_seen_at: nowIso,
            last_seen_label: 'Active now',
            availability_status: 'office_hours',
            active_connections: 2,
          },
        },
      ],
      unread_count: 1,
      is_muted: false,
      is_pinned: true,
      last_read_message_id: 'msg-t1-2',
      last_message: {
        id: 'msg-t1-3',
        message_type: 'text',
        body: 'Yes! You can submit the ER diagram PDF alongside the SQL script before 11:59 PM tomorrow.',
        sender_membership_id: TEACHER_1_MEM_ID,
        created_at: minsAgo(4),
      },
      last_message_at: minsAgo(4),
    },
    {
      conversation_id: 'conv-group-cse331',
      type: 'group',
      group: {
        id: 'grp-cse331',
        name: 'CSE331 · Database Systems (Sec 61_B)',
        type: 'course_group',
        slug: 'cse331-61b',
        avatar_file_id: null,
        is_read_only: false,
        member_count: 48,
      },
      participants: [
        {
          membership_id: TEACHER_1_MEM_ID,
          name: 'Dr. Farhana Rahman',
          avatar_file_id: null,
          role: 'teacher',
          presence: { status: 'online', is_online: true, last_seen_at: nowIso, last_seen_label: 'Active now', availability_status: 'available', active_connections: 2 },
        },
        {
          membership_id: CR_MEM_ID,
          name: 'Nusrat Jahan (CR)',
          avatar_file_id: null,
          role: 'cr_moderator',
          presence: { status: 'online', is_online: true, last_seen_at: nowIso, last_seen_label: 'Active now', availability_status: 'available', active_connections: 1 },
        },
      ],
      unread_count: 2,
      is_muted: false,
      is_pinned: true,
      last_read_message_id: 'msg-g1-1',
      last_message: {
        id: 'msg-g1-3',
        message_type: 'text',
        body: 'Lab 04 BCNF normalization worksheet is now uploaded in the Notice Center!',
        sender_membership_id: CR_MEM_ID,
        created_at: minsAgo(18),
      },
      last_message_at: minsAgo(18),
    },
    {
      conversation_id: 'conv-teacher-2',
      type: 'direct',
      group: null,
      participants: [
        {
          membership_id: TEACHER_2_MEM_ID,
          user_id: '01JUSR00000000000000000003',
          name: 'Prof. Mahmudul Hasan',
          avatar_file_id: null,
          role: 'teacher',
          department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
          designation: 'Assistant Professor',
          shared_courses: [
            { code: 'CSE332', title: 'Software Engineering', section_code: '61_B', offering_id: 'off-cse332', room_code: 'AB4-410' },
          ],
          presence: {
            status: 'offline',
            is_online: false,
            last_seen_at: minsAgo(14),
            last_seen_label: 'Active 14 minutes ago',
            availability_status: 'in_class',
            active_connections: 0,
          },
        },
      ],
      unread_count: 0,
      is_muted: false,
      is_pinned: false,
      last_read_message_id: 'msg-t2-1',
      last_message: {
        id: 'msg-t2-1',
        message_type: 'text',
        body: 'Make sure your Sprint 2 presentation slides cover sequence diagrams and API contracts.',
        sender_membership_id: TEACHER_2_MEM_ID,
        created_at: minsAgo(95),
      },
      last_message_at: minsAgo(95),
    },
    {
      conversation_id: 'conv-group-cse332',
      type: 'group',
      group: {
        id: 'grp-cse332',
        name: 'CSE332 · Software Engineering (61_B)',
        type: 'course_group',
        slug: 'cse332-61b',
        avatar_file_id: null,
        is_read_only: false,
        member_count: 46,
      },
      participants: [],
      unread_count: 0,
      is_muted: false,
      is_pinned: false,
      last_read_message_id: 'msg-g2-1',
      last_message: {
        id: 'msg-g2-1',
        message_type: 'text',
        body: 'Team 04 presentation slot confirmed for Thursday 10:30 AM in Room AB4-410.',
        sender_membership_id: PEER_MEM_ID,
        created_at: minsAgo(210),
      },
      last_message_at: minsAgo(210),
    },
  ];

  const messagesByConv: Record<string, ChatMessage[]> = {
    'conv-teacher-1': [
      {
        id: 'msg-t1-1',
        conversation_id: 'conv-teacher-1',
        sender_membership_id: TEACHER_1_MEM_ID,
        message_type: 'text',
        body: 'Assalamu Alaikum! Please review the normalization rubric I attached to the CSE331 Lab 04 assignment.',
        reply_to_message_id: null,
        is_pinned: true,
        edited_at: null,
        created_at: minsAgo(42),
        read_receipts_count: 1,
        sender: {
          id: TEACHER_1_MEM_ID,
          primary_role: { id: 'r-t', slug: 'teacher' },
          user: { id: '01JUSR00000000000000000002', name: 'Dr. Farhana Rahman', avatar_file_id: null },
        },
        attachments: [
          {
            id: 'att-1',
            file_object_id: 'file-rubric-1',
            file_object: {
              id: 'file-rubric-1',
              original_name: 'CSE331_Lab04_Normalization_Rubric.pdf',
              mime_type: 'application/pdf',
              size_bytes: 428_500,
            },
          },
        ],
        reactions_summary: [
          { emoji: '👍', count: 1, membership_ids: [STUDENT_MEM_ID], users: [{ membership_id: STUDENT_MEM_ID, name: 'Riyad Hasan' }] },
        ],
      },
      {
        id: 'msg-t1-2',
        conversation_id: 'conv-teacher-1',
        sender_membership_id: STUDENT_MEM_ID,
        message_type: 'text',
        body: 'Wa Alaikum Assalam Ma’am! Should we upload both the ER diagram PDF and the SQL migration file in Tasks?',
        reply_to_message_id: 'msg-t1-1',
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(16),
        read_receipts_count: 1,
        sender: {
          id: STUDENT_MEM_ID,
          primary_role: { id: 'r-s', slug: 'student' },
          user: { id: STUDENT_USER_ID, name: 'Riyad Hasan', avatar_file_id: null },
        },
        reply_to: {
          id: 'msg-t1-1',
          sender_membership_id: TEACHER_1_MEM_ID,
          body: 'Assalamu Alaikum! Please review the normalization rubric I attached to the CSE331 Lab 04 assignment.',
          message_type: 'text',
          sender: { user: { id: '01JUSR00000000000000000002', name: 'Dr. Farhana Rahman' } },
        },
        reactions_summary: [],
      },
      {
        id: 'msg-t1-3',
        conversation_id: 'conv-teacher-1',
        sender_membership_id: TEACHER_1_MEM_ID,
        message_type: 'text',
        body: 'Yes! You can submit the ER diagram PDF alongside the SQL script before 11:59 PM tomorrow.',
        reply_to_message_id: 'msg-t1-2',
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(4),
        read_receipts_count: 1,
        sender: {
          id: TEACHER_1_MEM_ID,
          primary_role: { id: 'r-t', slug: 'teacher' },
          user: { id: '01JUSR00000000000000000002', name: 'Dr. Farhana Rahman', avatar_file_id: null },
        },
        reply_to: {
          id: 'msg-t1-2',
          sender_membership_id: STUDENT_MEM_ID,
          body: 'Wa Alaikum Assalam Ma’am! Should we upload both the ER diagram PDF and the SQL migration file in Tasks?',
          message_type: 'text',
          sender: { user: { id: STUDENT_USER_ID, name: 'Riyad Hasan' } },
        },
        reactions_summary: [
          { emoji: '🙏', count: 1, membership_ids: [STUDENT_MEM_ID], users: [{ membership_id: STUDENT_MEM_ID, name: 'Riyad Hasan' }] },
        ],
      },
    ],
    'conv-group-cse331': [
      {
        id: 'msg-g1-1',
        conversation_id: 'conv-group-cse331',
        sender_membership_id: TEACHER_1_MEM_ID,
        message_type: 'text',
        body: 'Reminder: Quiz 02 on Indexing & Query Optimization will be held next Monday in Room AB4-502.',
        reply_to_message_id: null,
        is_pinned: true,
        edited_at: null,
        created_at: minsAgo(130),
        read_receipts_count: 34,
        sender: {
          id: TEACHER_1_MEM_ID,
          primary_role: { id: 'r-t', slug: 'teacher' },
          user: { id: '01JUSR00000000000000000002', name: 'Dr. Farhana Rahman', avatar_file_id: null },
        },
        reactions_summary: [
          { emoji: '👍', count: 12, membership_ids: [STUDENT_MEM_ID, CR_MEM_ID], users: [{ membership_id: STUDENT_MEM_ID, name: 'Riyad Hasan' }, { membership_id: CR_MEM_ID, name: 'Nusrat Jahan (CR)' }] },
          { emoji: '🔥', count: 4, membership_ids: [PEER_MEM_ID], users: [{ membership_id: PEER_MEM_ID, name: 'Tanvir Ahmed' }] },
        ],
      },
      {
        id: 'msg-g1-2',
        conversation_id: 'conv-group-cse331',
        sender_membership_id: PEER_MEM_ID,
        message_type: 'text',
        body: 'Does B+ Tree deletion come in Quiz 02 or only insertion and search?',
        reply_to_message_id: 'msg-g1-1',
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(45),
        read_receipts_count: 29,
        sender: {
          id: PEER_MEM_ID,
          primary_role: { id: 'r-s', slug: 'student' },
          user: { id: '01JUSR00000000000000000004', name: 'Tanvir Ahmed', avatar_file_id: null },
        },
        reply_to: {
          id: 'msg-g1-1',
          sender_membership_id: TEACHER_1_MEM_ID,
          body: 'Reminder: Quiz 02 on Indexing & Query Optimization will be held next Monday in Room AB4-502.',
          message_type: 'text',
          sender: { user: { id: '01JUSR00000000000000000002', name: 'Dr. Farhana Rahman' } },
        },
        reactions_summary: [],
      },
      {
        id: 'msg-g1-3',
        conversation_id: 'conv-group-cse331',
        sender_membership_id: CR_MEM_ID,
        message_type: 'text',
        body: 'Lab 04 BCNF normalization worksheet is now uploaded in the Notice Center!',
        reply_to_message_id: null,
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(18),
        read_receipts_count: 24,
        sender: {
          id: CR_MEM_ID,
          primary_role: { id: 'r-cr', slug: 'cr_moderator' },
          user: { id: '01JUSR00000000000000000005', name: 'Nusrat Jahan (CR)', avatar_file_id: null },
        },
        reactions_summary: [
          { emoji: '❤️', count: 7, membership_ids: [PEER_MEM_ID], users: [{ membership_id: PEER_MEM_ID, name: 'Tanvir Ahmed' }] },
        ],
      },
    ],
    'conv-teacher-2': [
      {
        id: 'msg-t2-1',
        conversation_id: 'conv-teacher-2',
        sender_membership_id: TEACHER_2_MEM_ID,
        message_type: 'text',
        body: 'Make sure your Sprint 2 presentation slides cover sequence diagrams and API contracts.',
        reply_to_message_id: null,
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(95),
        read_receipts_count: 1,
        sender: {
          id: TEACHER_2_MEM_ID,
          primary_role: { id: 'r-t', slug: 'teacher' },
          user: { id: '01JUSR00000000000000000003', name: 'Prof. Mahmudul Hasan', avatar_file_id: null },
        },
        reactions_summary: [],
      },
    ],
    'conv-group-cse332': [
      {
        id: 'msg-g2-1',
        conversation_id: 'conv-group-cse332',
        sender_membership_id: PEER_MEM_ID,
        message_type: 'text',
        body: 'Team 04 presentation slot confirmed for Thursday 10:30 AM in Room AB4-410.',
        reply_to_message_id: null,
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(210),
        read_receipts_count: 28,
        sender: {
          id: PEER_MEM_ID,
          primary_role: { id: 'r-s', slug: 'student' },
          user: { id: '01JUSR00000000000000000004', name: 'Tanvir Ahmed', avatar_file_id: null },
        },
        reactions_summary: [
          { emoji: '🎉', count: 5, membership_ids: [STUDENT_MEM_ID], users: [{ membership_id: STUDENT_MEM_ID, name: 'Riyad Hasan' }] },
        ],
      },
    ],
  };

  const groups: AcademicGroup[] = [
    {
      id: 'grp-cse331',
      university_id: UNIV_ID,
      type: 'course_group',
      name: 'CSE331 · Database Systems (Sec 61_B)',
      slug: 'cse331-61b',
      description: 'Official course workspace for lectures, SQL lab sheets, and quiz announcements.',
      join_policy: 'open',
      is_read_only: false,
      is_private: false,
      member_count: 48,
      department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
      course_offering: { id: 'off-cse331', course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' } },
      conversation: { id: 'conv-group-cse331', group_id: 'grp-cse331', type: 'group' },
    },
    {
      id: 'grp-cse332',
      university_id: UNIV_ID,
      type: 'course_group',
      name: 'CSE332 · Software Engineering (61_B)',
      slug: 'cse332-61b',
      description: 'Agile sprint reviews, SRS templates, and team presentation coordination.',
      join_policy: 'open',
      is_read_only: false,
      is_private: false,
      member_count: 46,
      department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
      course_offering: { id: 'off-cse332', course: { id: 'c-332', code: 'CSE332', title: 'Software Engineering' } },
      conversation: { id: 'conv-group-cse332', group_id: 'grp-cse332', type: 'group' },
    },
    {
      id: 'grp-official-cse',
      university_id: UNIV_ID,
      type: 'official_announcement',
      name: 'DIU CSE Official Notices',
      slug: 'diu-cse-official',
      description: 'Department-wide exam schedules, routine updates, and official academic notices.',
      join_policy: 'open',
      is_read_only: true,
      is_private: false,
      member_count: 1420,
      department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
      course_offering: null,
      conversation: null,
    },
    {
      id: 'grp-study-cp',
      university_id: UNIV_ID,
      type: 'study_group',
      name: 'DIU ACM & Competitive Programming',
      slug: 'diu-acm-cp',
      description: 'Weekly ICPC problem-solving sessions, mock contests, and graph theory bootcamps.',
      join_policy: 'open',
      is_read_only: false,
      is_private: false,
      member_count: 312,
      department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
      course_offering: null,
      conversation: null,
    },
  ];

  const notices: NoticeCenterItem[] = [
    {
      id: 'ntc-1',
      title: 'Quiz 02: B+ Trees, Indexing & Query Optimization',
      body: 'Covers Lecture 07–10 (Hash Indexing, B+ Tree search/insert, and Cost-Based Query Plans). Bring your student ID card. Duration: 25 minutes.',
      notice_type: 'quiz',
      priority: 'urgent',
      status: 'published',
      is_pinned: true,
      requires_acknowledgement: true,
      course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
      teacher: { membership_id: TEACHER_1_MEM_ID, name: 'Dr. Farhana Rahman' },
      source_groups: [{ id: 'grp-cse331', name: 'CSE331 · Database Systems (Sec 61_B)', type: 'course_group' }],
      published_at: minsAgo(180),
      deadline_at: hoursFromNow(18),
      cancelled_at: null,
      cancellation_reason: null,
      attachments: [
        {
          id: 'na-1',
          file_object_id: 'file-quiz2-syllabus',
          original_name: 'CSE331_Quiz02_Topics_Checklist.pdf',
          mime_type: 'application/pdf',
          size_bytes: 215_400,
        },
      ],
      countdown: {
        status: 'urgent',
        remaining_seconds: 18 * 3600,
        server_now_utc: nowIso,
        deadline_utc: hoursFromNow(18),
        display_timezone: 'Asia/Dhaka',
      },
      user_state: {
        is_read: false,
        read_at: null,
        is_saved: true,
        saved_at: minsAgo(60),
        is_acknowledged: false,
        acknowledged_at: null,
        is_completed: false,
        completed_at: null,
      },
    },
    {
      id: 'ntc-2',
      title: 'Assignment 03: Relational Schema Normalization (3NF & BCNF)',
      body: 'Submit your ER diagram PDF and normalized MySQL 8.4 DDL scripts via the Tasks & Submissions portal. Late submissions carry a 10% deduction.',
      notice_type: 'assignment',
      priority: 'high',
      status: 'published',
      is_pinned: false,
      requires_acknowledgement: false,
      course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
      teacher: { membership_id: TEACHER_1_MEM_ID, name: 'Dr. Farhana Rahman' },
      source_groups: [{ id: 'grp-cse331', name: 'CSE331 · Database Systems (Sec 61_B)', type: 'course_group' }],
      published_at: minsAgo(420),
      deadline_at: hoursFromNow(36),
      cancelled_at: null,
      cancellation_reason: null,
      attachments: [
        {
          id: 'na-2',
          file_object_id: 'file-assign3',
          original_name: 'Assignment_03_BCNF_Spec.pdf',
          mime_type: 'application/pdf',
          size_bytes: 512_000,
        },
      ],
      countdown: {
        status: 'due_soon',
        remaining_seconds: 36 * 3600,
        server_now_utc: nowIso,
        deadline_utc: hoursFromNow(36),
        display_timezone: 'Asia/Dhaka',
      },
      user_state: {
        is_read: true,
        read_at: minsAgo(120),
        is_saved: false,
        saved_at: null,
        is_acknowledged: true,
        acknowledged_at: minsAgo(115),
        is_completed: false,
        completed_at: null,
      },
    },
    {
      id: 'ntc-3',
      title: 'Sprint 2 Architecture Presentation & Live Demo Schedule',
      body: 'Each team has 12 minutes for live demo + 3 minutes Q&A. Upload your slide deck (PDF/PPTX) under Tasks before the presentation slot.',
      notice_type: 'presentation',
      priority: 'normal',
      status: 'published',
      is_pinned: false,
      requires_acknowledgement: true,
      course: { id: 'c-332', code: 'CSE332', title: 'Software Engineering' },
      teacher: { membership_id: TEACHER_2_MEM_ID, name: 'Prof. Mahmudul Hasan' },
      source_groups: [{ id: 'grp-cse332', name: 'CSE332 · Software Engineering (61_B)', type: 'course_group' }],
      published_at: minsAgo(900),
      deadline_at: hoursFromNow(96),
      cancelled_at: null,
      cancellation_reason: null,
      attachments: [],
      countdown: {
        status: 'upcoming',
        remaining_seconds: 96 * 3600,
        server_now_utc: nowIso,
        deadline_utc: hoursFromNow(96),
        display_timezone: 'Asia/Dhaka',
      },
      user_state: {
        is_read: true,
        read_at: minsAgo(300),
        is_saved: true,
        saved_at: minsAgo(290),
        is_acknowledged: false,
        acknowledged_at: null,
        is_completed: false,
        completed_at: null,
      },
    },
    {
      id: 'ntc-4',
      title: 'Spring 2026 Midterm Exam Seat Plan Published',
      body: 'Room allocations for all CSE 61st batch courses are now finalized. Students must report 15 minutes prior to exam start time.',
      notice_type: 'midterm_exam',
      priority: 'high',
      status: 'published',
      is_pinned: true,
      requires_acknowledgement: false,
      course: null,
      teacher: { membership_id: TEACHER_1_MEM_ID, name: 'CSE Department Office' },
      source_groups: [{ id: 'grp-official-cse', name: 'DIU CSE Official Notices', type: 'official_announcement' }],
      published_at: minsAgo(1600),
      deadline_at: hoursFromNow(168),
      cancelled_at: null,
      cancellation_reason: null,
      attachments: [],
      countdown: {
        status: 'upcoming',
        remaining_seconds: 168 * 3600,
        server_now_utc: nowIso,
        deadline_utc: hoursFromNow(168),
        display_timezone: 'Asia/Dhaka',
      },
      user_state: {
        is_read: true,
        read_at: minsAgo(700),
        is_saved: false,
        saved_at: null,
        is_acknowledged: false,
        acknowledged_at: null,
        is_completed: false,
        completed_at: null,
      },
    },
  ];

  const tasks: StudentTaskState[] = [
    {
      id: 'task-1',
      course_offering_id: 'off-cse331',
      task_type: 'assignment',
      title: 'Assignment 03: Relational Schema Normalization (3NF & BCNF)',
      instructions:
        'Design an ER diagram for a multi-university academic management database, convert it to 3NF/BCNF tables, and attach the schema SQL + PDF report.',
      max_score: '20',
      weight_percentage: '10',
      published_at: minsAgo(1440),
      due_at: hoursFromNow(36),
      late_submission_allowed: true,
      late_cutoff_at: hoursFromNow(60),
      status: 'published',
      student_status: 'pending',
      is_overdue: false,
      can_submit: true,
      course_offering: {
        id: 'off-cse331',
        section_code: '61_B',
        course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
        teacher_name: 'Dr. Farhana Rahman',
      },
      latest_submission: null,
      attempts_count: 0,
      submissions: [],
    },
    {
      id: 'task-2',
      course_offering_id: 'off-cse332',
      task_type: 'presentation',
      title: 'Sprint 2 Architecture & Live Demo Presentation Deck',
      instructions:
        'Upload your team slide deck (PDF/PPTX) with system context diagram, API contracts, and test coverage summary.',
      max_score: '15',
      weight_percentage: '10',
      published_at: minsAgo(2880),
      due_at: hoursFromNow(96),
      late_submission_allowed: false,
      late_cutoff_at: null,
      status: 'published',
      student_status: 'submitted',
      is_overdue: false,
      can_submit: true,
      course_offering: {
        id: 'off-cse332',
        section_code: '61_B',
        course: { id: 'c-332', code: 'CSE332', title: 'Software Engineering' },
        teacher_name: 'Prof. Mahmudul Hasan',
      },
      latest_submission: {
        id: 'sub-2',
        attempt_number: 1,
        submission_text: 'Uploaded Team 04 Sprint 2 architecture deck with sequence diagrams & live demo checklist.',
        status: 'submitted',
        is_late: false,
        submitted_at: minsAgo(190),
        score: null,
        feedback: null,
        graded_at: null,
        graded_by: null,
        files: [
          {
            id: 'sf-2',
            file_object_id: 'file-sub-deck',
            original_name: 'Team04_Sprint2_Architecture.pdf',
            mime_type: 'application/pdf',
            size_bytes: 2_340_000,
          },
        ],
      },
      attempts_count: 1,
      submissions: [
        {
          id: 'sub-2',
          attempt_number: 1,
          submission_text: 'Uploaded Team 04 Sprint 2 architecture deck with sequence diagrams & live demo checklist.',
          status: 'submitted',
          is_late: false,
          submitted_at: minsAgo(190),
          score: null,
          feedback: null,
          graded_at: null,
          graded_by: null,
          files: [
            {
              id: 'sf-2',
              file_object_id: 'file-sub-deck',
              original_name: 'Team04_Sprint2_Architecture.pdf',
              mime_type: 'application/pdf',
              size_bytes: 2_340_000,
            },
          ],
        },
      ],
    },
    {
      id: 'task-3',
      course_offering_id: 'off-cse331',
      task_type: 'quiz',
      title: 'Quiz 01: SQL Joins, Aggregations & Window Functions',
      instructions: 'Completed in-class SQL evaluation covering multi-table joins and CTEs.',
      max_score: '15',
      weight_percentage: '5',
      published_at: minsAgo(10_000),
      due_at: minsAgo(4_320),
      late_submission_allowed: false,
      late_cutoff_at: null,
      status: 'closed',
      student_status: 'graded',
      is_overdue: false,
      can_submit: false,
      course_offering: {
        id: 'off-cse331',
        section_code: '61_B',
        course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
        teacher_name: 'Dr. Farhana Rahman',
      },
      latest_submission: {
        id: 'sub-3',
        attempt_number: 1,
        submission_text: 'All 5 SQL queries executed with optimal indexing.',
        status: 'graded',
        is_late: false,
        submitted_at: minsAgo(4_400),
        score: '14.5',
        feedback: 'Excellent query plans! Minor alias polish on Q4 window frame.',
        graded_at: minsAgo(2_800),
        graded_by: 'Dr. Farhana Rahman',
        files: [],
      },
      attempts_count: 1,
      submissions: [
        {
          id: 'sub-3',
          attempt_number: 1,
          submission_text: 'All 5 SQL queries executed with optimal indexing.',
          status: 'graded',
          is_late: false,
          submitted_at: minsAgo(4_400),
          score: '14.5',
          feedback: 'Excellent query plans! Minor alias polish on Q4 window frame.',
          graded_at: minsAgo(2_800),
          graded_by: 'Dr. Farhana Rahman',
          files: [],
        },
      ],
    },
  ];

  const notifications: UserNotificationItem[] = [
    {
      id: 'notif-1',
      university_id: UNIV_ID,
      category: 'notices',
      notification_type: 'quiz_announced',
      title: 'Urgent Quiz Notice · CSE331',
      body: 'Dr. Farhana Rahman published Quiz 02: B+ Trees, Indexing & Query Optimization.',
      data_json: { notice_id: 'ntc-1' },
      read_at: null,
      created_at: minsAgo(25),
    },
    {
      id: 'notif-2',
      university_id: UNIV_ID,
      category: 'messaging',
      notification_type: 'new_message',
      title: 'New reply from Dr. Farhana Rahman',
      body: 'Yes! You can submit the ER diagram PDF alongside the SQL script before 11:59 PM tomorrow.',
      data_json: { conversation_id: 'conv-teacher-1' },
      read_at: null,
      created_at: minsAgo(4),
    },
    {
      id: 'notif-3',
      university_id: UNIV_ID,
      category: 'deadlines',
      notification_type: 'deadline_approaching',
      title: 'Deadline in 36 hours · Assignment 03',
      body: 'Relational Schema Normalization (3NF & BCNF) is due soon.',
      data_json: { task_id: 'task-1' },
      read_at: minsAgo(90),
      created_at: minsAgo(150),
    },
  ];

  const personalEvents: PlannerEventItem[] = [
    {
      id: 'pe-1',
      source_kind: 'personal',
      event_type: 'personal_reminder',
      title: 'Group study session — B+ Tree & Indexing practice',
      description: 'Meet with Tanvir & Nusrat at DIU Central Library 3rd Floor.',
      location: 'DIU Central Library',
      is_all_day: false,
      is_completed: false,
      is_saved: true,
      is_overdue: false,
      local_date: dhakaDateStr(1),
      starts_at_utc: hoursFromNow(22),
      ends_at_utc: hoursFromNow(24),
      display_timezone: 'Asia/Dhaka',
      starts_at_display: `${dhakaDateStr(1)} 16:00`,
      ends_at_display: `${dhakaDateStr(1)} 18:00`,
      category: 'study',
      color_hex: '#EF7E5A',
      countdown: { status: 'due_soon', remaining_seconds: 22 * 3600, server_now_utc: nowIso },
    },
  ];

  return {
    user: {
      id: STUDENT_USER_ID,
      name: 'Riyad Hasan',
      email: 'student@diu.edu.bd',
      phone: '+8801712345678',
      status: 'approved',
      is_super_admin: false,
      preferred_timezone: 'Asia/Dhaka',
      email_verified_at: '2026-01-10T08:00:00Z',
      last_login_at: nowIso,
    },
    privacy: {
      last_seen_visibility: 'university',
      availability_status: 'available',
    },
    conversations,
    messagesByConv,
    groups,
    joinedGroupIds: new Set(['grp-cse331', 'grp-cse332', 'grp-official-cse']),
    notices,
    tasks,
    notifications,
    personalEvents,
    reminderPrefs: {
      default_offsets_minutes: [1440, 180, 30],
      default_channel: 'push',
      reminders_enabled: true,
    },
    notifPrefs: [
      { scope_key: 'notices', category: 'Academic Notices', in_app_enabled: true, push_enabled: true, email_enabled: true, quiet_hours_start: '23:00', quiet_hours_end: '07:00' },
      { scope_key: 'deadlines', category: 'Deadlines & Reminders', in_app_enabled: true, push_enabled: true, email_enabled: true, quiet_hours_start: null, quiet_hours_end: null },
      { scope_key: 'messaging', category: 'Direct & Group Messages', in_app_enabled: true, push_enabled: true, email_enabled: false, quiet_hours_start: '23:00', quiet_hours_end: '07:00' },
      { scope_key: 'groups', category: 'Group Invitations & Updates', in_app_enabled: true, push_enabled: false, email_enabled: false, quiet_hours_start: null, quiet_hours_end: null },
    ],
    sessions: [
      { id: 1, name: 'Chrome · macOS (Live Web Session)', abilities: ['*'], is_current: true, last_used_at: nowIso, expires_at: hoursFromNow(720), created_at: minsAgo(65) },
      { id: 2, name: 'UniChat Mobile · iOS 18', abilities: ['*'], is_current: false, last_used_at: minsAgo(180), expires_at: hoursFromNow(700), created_at: minsAgo(4000) },
    ],
    devices: [
      { id: 'dev-1', platform: 'web', device_name: 'MacBook Pro · Chrome', device_identifier: 'web-chrome-01', app_version: '1.0.0', is_active: true, last_seen_at: nowIso, revoked_at: null },
      { id: 'dev-2', platform: 'ios', device_name: 'iPhone 15 Pro · UniChat Flutter', device_identifier: 'ios-fcm-02', app_version: '1.0.0', is_active: true, last_seen_at: minsAgo(180), revoked_at: null },
    ],
    blockedIds: new Set<string>(),
  };
}

function getState(): DemoState {
  if (!cachedState) cachedState = createInitialState();
  return cachedState;
}

function buildStudentRoutine(): RoutineTimetableResponse {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const today = dhakaTodayDayName();
  const currentTime = dhakaCurrentTimeHHMM();
  const [curH, curM] = currentTime.split(':').map(Number);
  const nowMin = (curH || 10) * 60 + (curM || 0);

  const mkEntry = (
    id: string,
    day: string,
    start: string,
    end: string,
    code: string,
    title: string,
    room: string,
    building: string,
    type: string,
    teacherName: string,
    designation: string,
    officeRoom: string,
  ): RoutineEntryItem => {
    const [sh = 9, sm = 0] = start.split(':').map(Number);
    const [eh = 10, em = 30] = end.split(':').map(Number);
    const sMin = sh * 60 + sm;
    const eMin = eh * 60 + em;
    return {
      id,
      academic_routine_id: 'rt-spring-2026',
      routine_title: 'Spring 2026 · B.Sc. in CSE (Section 61_B)',
      semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' },
      course_offering_id: `off-${code.toLowerCase()}`,
      course: { id: `c-${code.toLowerCase()}`, code, title, credits: 3 },
      section_code: '61_B',
      day_of_week: day,
      start_time: start,
      end_time: end,
      start_minutes: sMin,
      end_minutes: eMin,
      duration_minutes: eMin - sMin,
      room_number: room,
      building,
      entry_type: type,
      notes: null,
      teacher: {
        membership_id: code === 'CSE331' ? TEACHER_1_MEM_ID : TEACHER_2_MEM_ID,
        name: teacherName,
        designation,
        office_room: officeRoom,
      },
    };
  };

  const entries: RoutineEntryItem[] = [
    mkEntry('re-1', 'sunday', '09:00', '10:30', 'CSE331', 'Database Management Systems', 'AB4-502', 'Academic Building 4', 'lecture', 'Dr. Farhana Rahman', 'Associate Professor', 'AB4-708'),
    mkEntry('re-2', 'sunday', '11:00', '12:30', 'CSE332', 'Software Engineering', 'AB4-410', 'Academic Building 4', 'lecture', 'Prof. Mahmudul Hasan', 'Assistant Professor', 'AB4-612'),
    mkEntry('re-3', 'monday', '09:00', '10:30', 'CSE333', 'Computer Networks', 'AB4-304', 'Academic Building 4', 'lecture', 'Dr. Kamrul Islam', 'Professor', 'AB4-801'),
    mkEntry('re-4', 'monday', '11:00', '13:00', 'CSE331L', 'Database Systems Lab', 'LAB-204', 'Knowledge Tower', 'lab', 'Dr. Farhana Rahman', 'Associate Professor', 'AB4-708'),
    mkEntry('re-5', 'tuesday', '10:00', '11:30', 'CSE332', 'Software Engineering', 'AB4-410', 'Academic Building 4', 'lecture', 'Prof. Mahmudul Hasan', 'Assistant Professor', 'AB4-612'),
    mkEntry('re-6', 'tuesday', '14:00', '15:30', 'CSE335', 'Operating Systems', 'AB4-505', 'Academic Building 4', 'lecture', 'Tahmina Akter', 'Senior Lecturer', 'AB4-605'),
    mkEntry('re-7', 'wednesday', '09:00', '10:30', 'CSE331', 'Database Management Systems', 'AB4-502', 'Academic Building 4', 'lecture', 'Dr. Farhana Rahman', 'Associate Professor', 'AB4-708'),
    mkEntry('re-8', 'wednesday', '11:30', '13:30', 'CSE333L', 'Computer Networks Lab', 'LAB-302', 'Knowledge Tower', 'lab', 'Dr. Kamrul Islam', 'Professor', 'AB4-801'),
    mkEntry('re-9', 'thursday', '10:30', '12:00', 'CSE332', 'Software Engineering Sprint Demo', 'AB4-410', 'Academic Building 4', 'tutorial', 'Prof. Mahmudul Hasan', 'Assistant Professor', 'AB4-612'),
    mkEntry('re-10', 'thursday', '14:00', '15:30', 'CSE335', 'Operating Systems', 'AB4-505', 'Academic Building 4', 'lecture', 'Tahmina Akter', 'Senior Lecturer', 'AB4-605'),
  ];

  // If today is Friday/Saturday, also include a lively study workshop so Today view looks rich
  if (today === 'friday' || today === 'saturday') {
    entries.push(
      mkEntry('re-wk1', today, '10:00', '11:30', 'CSE331', 'Database Systems · Review Session', 'AB4-502', 'Academic Building 4', 'tutorial', 'Dr. Farhana Rahman', 'Associate Professor', 'AB4-708'),
      mkEntry('re-wk2', today, '14:00', '15:30', 'CSE332', 'Software Engineering · Sprint Prep', 'AB4-410', 'Academic Building 4', 'tutorial', 'Prof. Mahmudul Hasan', 'Assistant Professor', 'AB4-612'),
    );
  }

  const weekly_grid: Record<string, RoutineEntryItem[]> = {};
  const breaks_by_day: RoutineTimetableResponse['breaks_by_day'] = {};
  for (const d of days) {
    const dayEntries = entries.filter((e) => e.day_of_week === d).sort((a, b) => a.start_minutes - b.start_minutes);
    weekly_grid[d] = dayEntries;
    breaks_by_day[d] = [];
    for (let i = 0; i < dayEntries.length - 1; i++) {
      const curr = dayEntries[i]!;
      const nextItem = dayEntries[i + 1]!;
      const gap = nextItem.start_minutes - curr.end_minutes;
      if (gap > 0) {
        breaks_by_day[d]!.push({
          after_entry_id: curr.id,
          before_entry_id: nextItem.id,
          start_time: curr.end_time,
          end_time: nextItem.start_time,
          duration_minutes: gap,
        });
      }
    }
  }

  const todayClasses = weekly_grid[today] ?? [];
  const current = todayClasses.find((c) => nowMin >= c.start_minutes && nowMin < c.end_minutes) ?? null;
  const nextToday = todayClasses.find((c) => c.start_minutes > nowMin) ?? null;
  const next = nextToday
    ? { ...nextToday, starts_in_minutes: nextToday.start_minutes - nowMin, day_offset: 0 }
    : entries[0]
      ? { ...entries[0], starts_in_minutes: 180, day_offset: 1 }
      : null;

  return {
    display_timezone: 'Asia/Dhaka',
    server_now_utc: new Date().toISOString(),
    today_day: today,
    current_time_local: currentTime,
    current_class: current ? { ...current, remaining_minutes: current.end_minutes - nowMin } : null,
    next_class: next,
    today_classes: todayClasses,
    weekly_grid,
    breaks_by_day,
    total_classes: entries.length,
    entries,
  };
}

function buildPlannerView(state: DemoState, view: 'monthly' | 'weekly' | 'daily' | 'agenda'): PlannerViewResponse {
  const nowIso = new Date().toISOString();
  const academicEvents: PlannerEventItem[] = state.notices
    .filter((n) => n.deadline_at && n.status !== 'cancelled')
    .map((n, idx) => ({
      id: `cal-${n.id}`,
      source_kind: 'academic' as const,
      event_type: n.notice_type,
      title: n.title,
      description: n.body,
      location: n.course ? `${n.course.code} · Room AB4-502` : 'DIU Campus',
      is_all_day: false,
      is_completed: n.user_state.is_completed,
      is_saved: n.user_state.is_saved,
      is_overdue: false,
      local_date: dhakaDateStr(idx + 1),
      starts_at_utc: n.deadline_at!,
      ends_at_utc: n.deadline_at!,
      display_timezone: 'Asia/Dhaka',
      starts_at_display: `${dhakaDateStr(idx + 1)} 23:59`,
      ends_at_display: null,
      course: n.course,
      group: n.source_groups[0] ?? null,
      countdown: {
        status: n.user_state.is_completed ? 'completed' : n.countdown.status,
        remaining_seconds: n.countdown.remaining_seconds ?? 86400,
        server_now_utc: nowIso,
      },
    }));

  const events = [...academicEvents, ...state.personalEvents];
  const days: Record<string, PlannerEventItem[]> = {};
  for (const ev of events) {
    const existing = days[ev.local_date];
    days[ev.local_date] = existing ? [...existing, ev] : [ev];
  }

  return {
    view,
    display_timezone: 'Asia/Dhaka',
    anchor_date: dhakaDateStr(0),
    range: { from_utc: hoursFromNow(-168), to_utc: hoursFromNow(720) },
    summary: {
      total: events.length,
      upcoming_count: events.filter((e) => !e.is_completed && !e.is_overdue).length,
      overdue_count: events.filter((e) => e.is_overdue).length,
      completed_count: events.filter((e) => e.is_completed).length,
      saved_count: events.filter((e) => e.is_saved).length,
      conflict_count: 0,
    },
    conflicts: [],
    days,
    events,
  };
}

export async function handleDemoWebRequest<T>(
  rawPath: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const state = getState();
  const method = (options.method ?? 'GET').toUpperCase();
  const [pathname = '', queryStr = ''] = rawPath.split('?');
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const params = new URLSearchParams(queryStr);
  const body = parseBody(options.body);

  // AUTH
  if (path === '/auth/me') {
    return ok({
      user: state.user,
      memberships: [
        {
          id: STUDENT_MEM_ID,
          university_id: UNIV_ID,
          university: {
            id: UNIV_ID,
            code: 'DIU',
            slug: 'diu',
            name: 'Daffodil International University',
            short_name: 'DIU',
            default_timezone: 'Asia/Dhaka',
          },
          role: 'student',
          additional_roles: [],
          status: 'approved',
          student_profile: {
            student_id: '221-15-5120',
            department_id: 'dept-cse',
            program_id: 'prog-bsc-cse',
            batch_code: '61',
            section_code: '61_B',
          },
          teacher_profile: null,
          latest_verification_request: {
            id: 'vr-1',
            status: 'approved',
            requested_role_slug: 'student',
            review_notes: 'Verified via DIU Student Portal',
            reviewed_at: '2026-01-10T10:00:00Z',
          },
        },
      ],
    }) as ApiResponse<T>;
  }

  if (path === '/auth/login' && method === 'POST') {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('unichat_demo_signed_out');
    }
    return ok({ token: DEMO_WEB_TOKEN, user: state.user }) as ApiResponse<T>;
  }

  if (path === '/auth/logout' || path === '/auth/logout-all') {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('unichat_demo_signed_out', '1');
    }
    return ok({ logged_out: true }) as ApiResponse<T>;
  }

  if (path === '/auth/register/student' || path === '/auth/email/verify-otp' || path === '/auth/email/resend-otp') {
    return ok({ message: 'Demo verification succeeded. You can now sign in.' }) as ApiResponse<T>;
  }

  if (path === '/auth/account' && method === 'PATCH') {
    if (typeof body.name === 'string' && body.name.trim()) state.user.name = body.name.trim();
    if (typeof body.phone === 'string') state.user.phone = body.phone;
    if (typeof body.preferred_timezone === 'string') state.user.preferred_timezone = body.preferred_timezone;
    return ok({ user: state.user }) as ApiResponse<T>;
  }

  if (path === '/auth/sessions') {
    if (method === 'DELETE') {
      const revoked = state.sessions.filter((s) => !s.is_current).length;
      state.sessions = state.sessions.filter((s) => s.is_current);
      return ok({ revoked_count: revoked }) as ApiResponse<T>;
    }
    return ok(state.sessions) as ApiResponse<T>;
  }
  if (path.startsWith('/auth/sessions/') && method === 'DELETE') {
    const sid = Number(path.split('/').pop());
    state.sessions = state.sessions.filter((s) => s.id !== sid);
    return ok({ deleted: true }) as ApiResponse<T>;
  }

  if (path === '/auth/devices') {
    return ok(state.devices) as ApiResponse<T>;
  }
  if (path.startsWith('/auth/devices/') && method === 'DELETE') {
    const did = path.split('/').pop();
    state.devices = state.devices.filter((d) => d.id !== did);
    return ok({ deleted: true }) as ApiResponse<T>;
  }

  // PUBLIC CATALOG
  if (path === '/universities') {
    return ok([
      { id: UNIV_ID, code: 'DIU', slug: 'diu', name: 'Daffodil International University', short_name: 'DIU', default_timezone: 'Asia/Dhaka', student_id_pattern: '^\\d{3}-\\d{2}-\\d{4,5}$' },
    ]) as ApiResponse<T>;
  }
  if (path.startsWith('/universities/') && path.endsWith('/catalog')) {
    return ok({
      departments: [
        {
          id: 'dept-cse',
          university_id: UNIV_ID,
          code: 'CSE',
          name: 'Computer Science & Engineering',
          short_name: 'CSE',
          programs: [{ id: 'prog-bsc-cse', university_id: UNIV_ID, department_id: 'dept-cse', code: 'BSC-CSE', name: 'B.Sc. in Computer Science & Engineering', degree_level: 'undergraduate', duration_years: 4 }],
        },
      ],
    }) as ApiResponse<T>;
  }

  // PRESENCE
  if (path === '/presence/heartbeat' || path === '/presence/disconnect') {
    return ok({ status: 'online' }) as ApiResponse<T>;
  }
  if (path === '/presence/privacy') {
    if (method === 'PATCH') {
      if (body.last_seen_visibility) state.privacy.last_seen_visibility = body.last_seen_visibility as DemoState['privacy']['last_seen_visibility'];
      if (body.availability_status) state.privacy.availability_status = body.availability_status as DemoState['privacy']['availability_status'];
    }
    return ok(state.privacy) as ApiResponse<T>;
  }

  // NOTIFICATIONS
  if (path === '/notifications/unread-count') {
    const unread = state.notifications.filter((n) => !n.read_at).length;
    return ok({ total_unread: unread }) as ApiResponse<T>;
  }
  if (path === '/notifications') {
    return okPaginated(state.notifications) as ApiResponse<T>;
  }
  if (path === '/notifications/read-all' && method === 'POST') {
    const ts = new Date().toISOString();
    state.notifications = state.notifications.map((n) => ({ ...n, read_at: n.read_at ?? ts }));
    return ok({ updated: true }) as ApiResponse<T>;
  }
  if (/^\/notifications\/[^/]+\/read$/.test(path) && method === 'POST') {
    const nid = path.split('/')[2];
    const ts = new Date().toISOString();
    state.notifications = state.notifications.map((n) => (n.id === nid ? { ...n, read_at: ts } : n));
    return ok({ read_at: ts }) as ApiResponse<T>;
  }
  if (path === '/notifications/preferences') {
    if (method === 'PUT' && Array.isArray(body.preferences)) {
      state.notifPrefs = body.preferences as NotificationPreferenceItem[];
    }
    return ok(state.notifPrefs) as ApiResponse<T>;
  }

  // GROUPS
  if (path === '/groups/my') {
    return ok(state.groups.filter((g) => state.joinedGroupIds.has(g.id))) as ApiResponse<T>;
  }
  if (path === '/groups') {
    const type = params.get('type');
    const list = type ? state.groups.filter((g) => g.type === type) : state.groups;
    return okPaginated(list) as ApiResponse<T>;
  }
  if (/^\/groups\/[^/]+\/join$/.test(path) && method === 'POST') {
    const gid = path.split('/')[2] ?? '';
    state.joinedGroupIds.add(gid);
    state.groups = state.groups.map((g) => (g.id === gid ? { ...g, member_count: g.member_count + 1 } : g));
    return ok({ joined: true, status: 'active' }) as ApiResponse<T>;
  }

  // NOTICE CENTER
  if (path === '/notice-center') {
    let items = [...state.notices];
    const type = params.get('type') || params.get('notice_type');
    const filter = params.get('filter');
    const search = (params.get('search') || '').toLowerCase().trim();
    if (type && type !== 'all') items = items.filter((n) => n.notice_type === type);
    if (filter === 'unread') items = items.filter((n) => !n.user_state.is_read);
    if (filter === 'saved') items = items.filter((n) => n.user_state.is_saved);
    if (filter === 'completed') items = items.filter((n) => n.user_state.is_completed);
    if (search) {
      items = items.filter(
        (n) =>
          n.title.toLowerCase().includes(search) ||
          n.body.toLowerCase().includes(search) ||
          (n.course?.code.toLowerCase().includes(search) ?? false),
      );
    }
    return okPaginated(items) as ApiResponse<T>;
  }
  if (/^\/notice-center\/[^/]+\/(read|save|acknowledge|complete)$/.test(path) && method === 'POST') {
    const [, , nid, action] = path.split('/');
    const ts = new Date().toISOString();
    let updatedState: NoticeCenterItem['user_state'] | null = null;
    state.notices = state.notices.map((n) => {
      if (n.id !== nid) return n;
      const us = { ...n.user_state };
      if (action === 'read') {
        us.is_read = true;
        us.read_at = ts;
      } else if (action === 'save') {
        us.is_saved = !us.is_saved;
        us.saved_at = us.is_saved ? ts : null;
      } else if (action === 'acknowledge') {
        us.is_acknowledged = true;
        us.acknowledged_at = ts;
        us.is_read = true;
        us.read_at = us.read_at ?? ts;
      } else if (action === 'complete') {
        us.is_completed = !us.is_completed;
        us.completed_at = us.is_completed ? ts : null;
      }
      updatedState = us;
      return { ...n, user_state: us };
    });
    return ok(updatedState ?? {}) as ApiResponse<T>;
  }

  // STUDENT TASKS
  if (path === '/tasks') {
    const summary = {
      total: state.tasks.length,
      pending: state.tasks.filter((t) => t.student_status === 'pending').length,
      submitted: state.tasks.filter((t) => t.student_status === 'submitted').length,
      graded: state.tasks.filter((t) => t.student_status === 'graded').length,
      overdue: state.tasks.filter((t) => t.is_overdue).length,
    };
    return ok({ summary, tasks: state.tasks }) as ApiResponse<T>;
  }
  if (/^\/tasks\/[^/]+\/submit$/.test(path) && method === 'POST') {
    const tid = path.split('/')[2];
    const nowIso = new Date().toISOString();
    const uploadedFiles = (body._files as Array<{ name: string; type: string; size: number }> | undefined) ?? [];
    state.tasks = state.tasks.map((t) => {
      if (t.id !== tid) return t;
      const nextAttempt = t.attempts_count + 1;
      const newSub = {
        id: `sub-${Date.now()}`,
        attempt_number: nextAttempt,
        submission_text: typeof body.submission_text === 'string' ? body.submission_text : null,
        status: 'submitted',
        is_late: false,
        submitted_at: nowIso,
        score: null,
        feedback: null,
        graded_at: null,
        graded_by: null,
        files: uploadedFiles.map((f, idx) => ({
          id: `sf-${Date.now()}-${idx}`,
          file_object_id: `file-${Date.now()}-${idx}`,
          original_name: f.name,
          mime_type: f.type,
          size_bytes: f.size,
        })),
      };
      return {
        ...t,
        student_status: 'submitted',
        latest_submission: newSub,
        attempts_count: nextAttempt,
        submissions: [newSub, ...t.submissions],
      };
    });
    return ok({ submitted: true }) as ApiResponse<T>;
  }

  // ROUTINE
  if (path === '/routines/student') {
    return ok(buildStudentRoutine()) as ApiResponse<T>;
  }

  // PLANNER / CALENDAR
  if (path === '/calendar/view') {
    const view = (params.get('view') as PlannerViewResponse['view']) || 'agenda';
    return ok(buildPlannerView(state, view)) as ApiResponse<T>;
  }
  if (path === '/calendar/reminder-preferences') {
    if (method === 'PUT') {
      state.reminderPrefs = {
        ...state.reminderPrefs,
        ...(body as Partial<DemoState['reminderPrefs']>),
      };
    }
    return ok(state.reminderPrefs) as ApiResponse<T>;
  }
  if (path === '/calendar/personal-events' && method === 'POST') {
    const nowIso = new Date().toISOString();
    const starts = typeof body.starts_at === 'string' ? body.starts_at : hoursFromNow(24);
    const ev: PlannerEventItem = {
      id: `pe-${Date.now()}`,
      source_kind: 'personal',
      event_type: 'personal_reminder',
      title: String(body.title || 'Personal Study Reminder'),
      description: typeof body.description === 'string' ? body.description : null,
      location: typeof body.location === 'string' ? body.location : null,
      is_all_day: Boolean(body.is_all_day),
      is_completed: false,
      is_saved: false,
      is_overdue: false,
      local_date: starts.slice(0, 10),
      starts_at_utc: starts,
      ends_at_utc: typeof body.ends_at === 'string' ? body.ends_at : null,
      display_timezone: 'Asia/Dhaka',
      starts_at_display: starts.replace('T', ' ').slice(0, 16),
      ends_at_display: null,
      category: 'personal',
      color_hex: '#EF7E5A',
      countdown: { status: 'upcoming', remaining_seconds: 86400, server_now_utc: nowIso },
    };
    state.personalEvents = [ev, ...state.personalEvents];
    return ok(ev) as ApiResponse<T>;
  }
  if (path.startsWith('/calendar/personal-events/')) {
    const eid = path.split('/').pop();
    if (method === 'DELETE') {
      state.personalEvents = state.personalEvents.filter((e) => e.id !== eid);
      return ok({ deleted: true }) as ApiResponse<T>;
    }
    if (method === 'PATCH') {
      state.personalEvents = state.personalEvents.map((e) =>
        e.id === eid ? { ...e, ...(body as Partial<PlannerEventItem>) } : e,
      );
      return ok({ updated: true }) as ApiResponse<T>;
    }
  }
  if (/^\/calendar\/events\/[^/]+\/(complete|save)$/.test(path) && method === 'POST') {
    const [, , eid = '', flag] = path.split('/');
    const noticeId = eid.replace(/^cal-/, '');
    state.notices = state.notices.map((n) => {
      if (n.id !== noticeId) return n;
      const us = { ...n.user_state };
      if (flag === 'complete') us.is_completed = !us.is_completed;
      if (flag === 'save') us.is_saved = !us.is_saved;
      return { ...n, user_state: us };
    });
    return ok({ updated: true }) as ApiResponse<T>;
  }

  // MESSAGING & CONTACTS
  if (path === '/messaging/contacts/teachers') {
    const teachers: AuthorizedContactTeacher[] = [
      {
        membership_id: TEACHER_1_MEM_ID,
        user_id: '01JUSR00000000000000000002',
        name: 'Dr. Farhana Rahman',
        avatar_file_id: null,
        role: 'teacher',
        designation: 'Associate Professor',
        office_room: 'AB4-708',
        office_hours: { sun_tue: '11:00 AM – 01:00 PM' },
        department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
        courses: [{ code: 'CSE331', title: 'Database Management Systems', section_code: '61_B', offering_id: 'off-cse331', room_code: 'AB4-502' }],
        conversation_id: 'conv-teacher-1',
        presence: { status: 'online', is_online: true, last_seen_at: new Date().toISOString(), last_seen_label: 'Active now', availability_status: 'office_hours', active_connections: 2 },
      },
      {
        membership_id: TEACHER_2_MEM_ID,
        user_id: '01JUSR00000000000000000003',
        name: 'Prof. Mahmudul Hasan',
        avatar_file_id: null,
        role: 'teacher',
        designation: 'Assistant Professor',
        office_room: 'AB4-612',
        office_hours: { mon_wed: '02:00 PM – 04:00 PM' },
        department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
        courses: [{ code: 'CSE332', title: 'Software Engineering', section_code: '61_B', offering_id: 'off-cse332', room_code: 'AB4-410' }],
        conversation_id: 'conv-teacher-2',
        presence: { status: 'offline', is_online: false, last_seen_at: minsAgo(14), last_seen_label: 'Active 14 minutes ago', availability_status: 'in_class', active_connections: 0 },
      },
    ];
    return ok({ teachers }) as ApiResponse<T>;
  }

  if (path === '/conversations' && method === 'GET') {
    return okPaginated(state.conversations) as ApiResponse<T>;
  }

  if (path === '/conversations/direct' && method === 'POST') {
    const targetId = String(body.recipient_membership_id || TEACHER_1_MEM_ID);
    const existing = state.conversations.find(
      (c) => c.type === 'direct' && c.participants.some((p) => p.membership_id === targetId),
    );
    return ok({ id: existing?.conversation_id ?? 'conv-teacher-1' }) as ApiResponse<T>;
  }

  const convProfileMatch = path.match(/^\/conversations\/([^/]+)\/profile$/);
  if (convProfileMatch) {
    const cid = convProfileMatch[1]!;
    const conv = state.conversations.find((c) => c.conversation_id === cid) ?? state.conversations[0]!;
    const msgs = state.messagesByConv[cid] ?? [];
    const shared_attachments = msgs.flatMap((m) =>
      (m.attachments ?? []).map((a) => ({
        id: a.id,
        message_id: m.id,
        file_object_id: a.file_object_id,
        original_name: a.file_object?.original_name ?? 'attachment.pdf',
        mime_type: a.file_object?.mime_type ?? 'application/pdf',
        size_bytes: a.file_object?.size_bytes ?? 120_000,
        created_at: m.created_at,
      })),
    );
    const peer = conv.participants[0];
    const profile: ConversationProfileResponse =
      conv.type === 'direct' && peer
        ? {
            type: 'direct',
            conversation_id: cid,
            preferences: { is_pinned: conv.is_pinned, is_muted: conv.is_muted, is_archived: false },
            peer: {
              membership_id: peer.membership_id,
              user_id: peer.user_id ?? 'u-peer',
              name: peer.name,
              avatar_file_id: null,
              role: peer.role ?? 'teacher',
              university: { id: UNIV_ID, code: 'DIU', name: 'Daffodil International University', short_name: 'DIU' },
              presence: peer.presence ?? null,
              availability_status: peer.presence?.availability_status ?? 'available',
              shared_courses: peer.shared_courses ?? [],
              is_blocked_by_me: state.blockedIds.has(peer.membership_id),
              has_blocked_me: false,
              teacher: {
                designation: peer.designation ?? 'Associate Professor',
                department: peer.department
                  ? { id: peer.department.id, code: peer.department.code, name: peer.department.name, short_name: peer.department.short_name ?? 'CSE' }
                  : null,
                office_room: peer.membership_id === TEACHER_1_MEM_ID ? 'AB4-708' : 'AB4-612',
                office_hours: { schedule: 'Sun–Thu · 11:00 AM – 01:00 PM' },
                specialization: 'Distributed Databases & Cloud Systems',
                official_email: peer.membership_id === TEACHER_1_MEM_ID ? 'teacher@diu.edu.bd' : 'mahmudul@diu.edu.bd',
                courses_taught: peer.shared_courses ?? [],
              },
            },
            shared_attachments,
          }
        : {
            type: 'group',
            conversation_id: cid,
            preferences: { is_pinned: conv.is_pinned, is_muted: conv.is_muted, is_archived: false },
            group: {
              id: conv.group?.id ?? 'grp-cse331',
              name: conv.group?.name ?? 'Academic Group',
              type: conv.group?.type ?? 'course_group',
              description: 'Official course collaboration channel with real-time notices & resources.',
              is_read_only: conv.group?.is_read_only ?? false,
              member_count: conv.group?.member_count ?? 48,
              department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
              course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
            },
            members: [
              { membership_id: TEACHER_1_MEM_ID, name: 'Dr. Farhana Rahman', role: 'teacher', presence: { status: 'online', is_online: true, last_seen_at: new Date().toISOString(), last_seen_label: 'Active now', availability_status: 'available', active_connections: 2 } },
              { membership_id: CR_MEM_ID, name: 'Nusrat Jahan (CR)', role: 'cr_moderator', presence: { status: 'online', is_online: true, last_seen_at: new Date().toISOString(), last_seen_label: 'Active now', availability_status: 'available', active_connections: 1 } },
              { membership_id: STUDENT_MEM_ID, name: 'Riyad Hasan', role: 'student', presence: { status: 'online', is_online: true, last_seen_at: new Date().toISOString(), last_seen_label: 'Active now', availability_status: 'available', active_connections: 1 } },
              { membership_id: PEER_MEM_ID, name: 'Tanvir Ahmed', role: 'student', presence: { status: 'offline', is_online: false, last_seen_at: minsAgo(22), last_seen_label: 'Active 22 minutes ago', availability_status: 'available', active_connections: 0 } },
            ],
            shared_attachments,
          };
    return ok(profile) as ApiResponse<T>;
  }

  const convMessagesMatch = path.match(/^\/conversations\/([^/]+)\/messages$/);
  if (convMessagesMatch) {
    const cid = convMessagesMatch[1]!;
    const msgs = state.messagesByConv[cid] ?? [];
    if (method === 'GET') {
      const q = (params.get('q') || '').toLowerCase().trim();
      const filtered = q ? msgs.filter((m) => (m.body ?? '').toLowerCase().includes(q)) : msgs;
      return okPaginated(filtered) as ApiResponse<T>;
    }
    if (method === 'POST') {
      const nowIso = new Date().toISOString();
      const replyId = typeof body.reply_to_message_id === 'string' ? body.reply_to_message_id : null;
      const replyTarget = replyId ? msgs.find((m) => m.id === replyId) : null;
      const uploadedFiles = (body._files as Array<{ name: string; type: string; size: number }> | undefined) ?? [];
      const newMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        conversation_id: cid,
        sender_membership_id: STUDENT_MEM_ID,
        message_type: uploadedFiles.length > 0 ? 'file' : 'text',
        body: typeof body.body === 'string' ? body.body : uploadedFiles[0]?.name ?? '',
        reply_to_message_id: replyId,
        is_pinned: false,
        edited_at: null,
        created_at: nowIso,
        read_receipts_count: 1,
        sender: {
          id: STUDENT_MEM_ID,
          primary_role: { id: 'r-s', slug: 'student' },
          user: { id: STUDENT_USER_ID, name: state.user.name, avatar_file_id: null },
        },
        reply_to: replyTarget
          ? {
              id: replyTarget.id,
              sender_membership_id: replyTarget.sender_membership_id,
              body: replyTarget.body,
              message_type: replyTarget.message_type,
              sender: replyTarget.sender?.user ? { user: { id: replyTarget.sender.user.id, name: replyTarget.sender.user.name } } : null,
            }
          : null,
        attachments: uploadedFiles.map((f, idx) => ({
          id: `att-${Date.now()}-${idx}`,
          file_object_id: `file-${Date.now()}-${idx}`,
          file_object: { id: `file-${Date.now()}-${idx}`, original_name: f.name, mime_type: f.type, size_bytes: f.size },
        })),
        reactions_summary: [],
      };
      state.messagesByConv[cid] = [...msgs, newMsg];
      state.conversations = state.conversations.map((c) =>
        c.conversation_id === cid
          ? {
              ...c,
              last_message: { id: newMsg.id, message_type: newMsg.message_type, body: newMsg.body, sender_membership_id: STUDENT_MEM_ID, created_at: nowIso },
              last_message_at: nowIso,
            }
          : c,
      );
      return ok(newMsg) as ApiResponse<T>;
    }
  }

  const singleMsgMatch = path.match(/^\/conversations\/([^/]+)\/messages\/([^/]+)$/);
  if (singleMsgMatch) {
    const cid = singleMsgMatch[1]!;
    const mid = singleMsgMatch[2]!;
    if (method === 'PATCH') {
      let updated: ChatMessage | null = null;
      state.messagesByConv[cid] = (state.messagesByConv[cid] ?? []).map((m) => {
        if (m.id !== mid) return m;
        updated = { ...m, body: String(body.body ?? m.body), edited_at: new Date().toISOString() };
        return updated;
      });
      return ok(updated ?? {}) as ApiResponse<T>;
    }
    if (method === 'DELETE') {
      state.messagesByConv[cid] = (state.messagesByConv[cid] ?? []).filter((m) => m.id !== mid);
      return ok({ deleted: true }) as ApiResponse<T>;
    }
  }

  const reactMatch = path.match(/^\/conversations\/([^/]+)\/messages\/([^/]+)\/reactions$/);
  if (reactMatch && method === 'POST') {
    const cid = reactMatch[1]!;
    const mid = reactMatch[2]!;
    const emoji = String(body.emoji || '👍');
    let nextSummary: ReactionSummaryItem[] = [];
    state.messagesByConv[cid] = (state.messagesByConv[cid] ?? []).map((m) => {
      if (m.id !== mid) return m;
      const list = [...(m.reactions_summary ?? [])].map((r) => ({ ...r, membership_ids: [...r.membership_ids], users: [...r.users] }));
      const idx = list.findIndex((r) => r.emoji === emoji);
      if (idx >= 0) {
        const entry = list[idx]!;
        if (entry.membership_ids.includes(STUDENT_MEM_ID)) {
          entry.membership_ids = entry.membership_ids.filter((id) => id !== STUDENT_MEM_ID);
          entry.users = entry.users.filter((u) => u.membership_id !== STUDENT_MEM_ID);
          entry.count = Math.max(0, entry.count - 1);
          if (entry.count === 0) list.splice(idx, 1);
        } else {
          entry.membership_ids.push(STUDENT_MEM_ID);
          entry.users.push({ membership_id: STUDENT_MEM_ID, name: state.user.name });
          entry.count += 1;
        }
      } else {
        list.push({ emoji, count: 1, membership_ids: [STUDENT_MEM_ID], users: [{ membership_id: STUDENT_MEM_ID, name: state.user.name }] });
      }
      nextSummary = list;
      return { ...m, reactions_summary: list };
    });
    return ok({ reactions_summary: nextSummary }) as ApiResponse<T>;
  }

  const pinMatch = path.match(/^\/conversations\/([^/]+)\/messages\/([^/]+)\/pin$/);
  if (pinMatch) {
    const cid = pinMatch[1]!;
    const mid = pinMatch[2]!;
    const isPinned = method === 'POST';
    state.messagesByConv[cid] = (state.messagesByConv[cid] ?? []).map((m) => (m.id === mid ? { ...m, is_pinned: isPinned } : m));
    return ok({ is_pinned: isPinned }) as ApiResponse<T>;
  }

  const forwardMatch = path.match(/^\/conversations\/([^/]+)\/messages\/([^/]+)\/forward$/);
  if (forwardMatch && method === 'POST') {
    const srcCid = forwardMatch[1]!;
    const mid = forwardMatch[2]!;
    const targetCid = String(body.target_conversation_id || srcCid);
    const orig = (state.messagesByConv[srcCid] ?? []).find((m) => m.id === mid);
    if (orig) {
      const nowIso = new Date().toISOString();
      const fwd: ChatMessage = {
        ...orig,
        id: `msg-fwd-${Date.now()}`,
        conversation_id: targetCid,
        sender_membership_id: STUDENT_MEM_ID,
        created_at: nowIso,
        metadata_json: { forwarded: true },
        reactions_summary: [],
      };
      state.messagesByConv[targetCid] = [...(state.messagesByConv[targetCid] ?? []), fwd];
    }
    return ok({ forwarded: true }) as ApiResponse<T>;
  }

  const pinnedListMatch = path.match(/^\/conversations\/([^/]+)\/pinned-messages$/);
  if (pinnedListMatch) {
    const cid = pinnedListMatch[1]!;
    return ok((state.messagesByConv[cid] ?? []).filter((m) => m.is_pinned)) as ApiResponse<T>;
  }

  const readMatch = path.match(/^\/conversations\/([^/]+)\/read$/);
  if (readMatch) {
    const cid = readMatch[1]!;
    state.conversations = state.conversations.map((c) => (c.conversation_id === cid ? { ...c, unread_count: 0 } : c));
    return ok({ read: true }) as ApiResponse<T>;
  }

  const prefMatch = path.match(/^\/conversations\/([^/]+)\/preferences$/);
  if (prefMatch) {
    const cid = prefMatch[1]!;
    let updated = { is_pinned: false, is_muted: false };
    state.conversations = state.conversations.map((c) => {
      if (c.conversation_id !== cid) return c;
      updated = {
        is_pinned: typeof body.is_pinned === 'boolean' ? body.is_pinned : c.is_pinned,
        is_muted: typeof body.is_muted === 'boolean' ? body.is_muted : c.is_muted,
      };
      return { ...c, ...updated };
    });
    return ok(updated) as ApiResponse<T>;
  }

  if (path.endsWith('/typing')) {
    return ok({ typing: true }) as ApiResponse<T>;
  }

  if (path === '/messaging/blocks' && method === 'POST') {
    if (typeof body.blocked_membership_id === 'string') state.blockedIds.add(body.blocked_membership_id);
    return ok({ blocked: true }) as ApiResponse<T>;
  }
  if (path.startsWith('/messaging/blocks/') && method === 'DELETE') {
    state.blockedIds.delete(path.split('/').pop() ?? '');
    return ok({ unblocked: true }) as ApiResponse<T>;
  }

  return ok({}) as ApiResponse<T>;
}

export function triggerDemoDownload(filename: string): void {
  if (typeof window === 'undefined') return;
  const content = `UniChat Live Demo Attachment\nFile: ${filename}\nGenerated at: ${new Date().toISOString()}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
