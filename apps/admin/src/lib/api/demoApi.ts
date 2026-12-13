import type { ApiResponse, PaginatedResponse } from '@unichat/api-types';
import type { ApiRequestOptions } from './client';

export const DEMO_ADMIN_TOKEN = 'unichat-demo-admin-token';
const UNIV_ID = '01JDIU00000000000000000001';
const TEACHER_USER_ID = '01JUSR00000000000000000002';
const TEACHER_MEM_ID = '01JMEM00000000000000000002';
const STUDENT_1_MEM_ID = '01JMEM00000000000000000001';
const STUDENT_2_MEM_ID = '01JMEM00000000000000000004';

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3600_000).toISOString();
}

function minsAgo(m: number): string {
  return new Date(Date.now() - m * 60_000).toISOString();
}

function dhakaTodayDayName(): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dhaka', weekday: 'long' })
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
  return `${parts.find((p) => p.type === 'hour')?.value ?? '10'}:${parts.find((p) => p.type === 'minute')?.value ?? '00'}`;
}

function ok<T>(data: T, message = 'OK'): ApiResponse<T> {
  return {
    success: true,
    message,
    data,
    meta: {
      request_id: `demo-adm-${Date.now()}`,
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
      request_id: `demo-adm-${Date.now()}`,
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
    const targetGroups: string[] = [];
    const files: Array<{ name: string; type: string; size: number }> = [];
    body.forEach((v, k) => {
      if (typeof File !== 'undefined' && v instanceof File) {
        files.push({ name: v.name, type: v.type || 'application/octet-stream', size: v.size });
      } else if (k === 'target_group_ids[]' || k === 'target_group_ids') {
        targetGroups.push(String(v));
      } else {
        out[k] = v;
      }
    });
    if (targetGroups.length > 0) out.target_group_ids = targetGroups;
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

interface AdminDemoState {
  teacherNotices: Array<Record<string, unknown>>;
  teacherTasks: Array<Record<string, unknown>>;
  submissionsByTask: Record<string, Array<Record<string, unknown>>>;
  conversations: Array<Record<string, unknown>>;
  messagesByConv: Record<string, Array<Record<string, unknown>>>;
  departments: Array<Record<string, unknown>>;
  programs: Array<Record<string, unknown>>;
  academicYears: Array<Record<string, unknown>>;
  semesters: Array<Record<string, unknown>>;
  courses: Array<Record<string, unknown>>;
  offerings: Array<Record<string, unknown>>;
  verifications: Array<Record<string, unknown>>;
  teachers: Array<Record<string, unknown>>;
  students: Array<Record<string, unknown>>;
  groups: Array<Record<string, unknown>>;
  routines: Array<Record<string, unknown>>;
  calendarEvents: Array<Record<string, unknown>>;
  reports: Array<Record<string, unknown>>;
  universities: Array<Record<string, unknown>>;
  globalUsers: Array<Record<string, unknown>>;
  admins: Array<Record<string, unknown>>;
  settings: Array<{ key: string; group: string; value: unknown; description: string | null }>;
}

let cachedAdminState: AdminDemoState | null = null;

function createAdminState(): AdminDemoState {
  const nowIso = new Date().toISOString();

  const teacherNotices: Array<Record<string, unknown>> = [
    {
      id: 'ntc-1',
      title: 'Quiz 02: B+ Trees, Indexing & Query Optimization',
      body: 'Covers Lecture 07–10 (Hash Indexing, B+ Tree search/insert, and Cost-Based Query Plans). Bring your student ID card.',
      notice_type: 'quiz',
      priority: 'urgent',
      status: 'published',
      is_pinned: true,
      requires_acknowledgement: true,
      cancellation_reason: null,
      cancelled_at: null,
      course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
      target_groups: [{ id: 'grp-cse331', name: 'CSE331 · Database Systems (Sec 61_B)', type: 'course_group' }],
      attachments: [
        { id: 'na-1', file_object_id: 'file-q2', original_name: 'CSE331_Quiz02_Topics_Checklist.pdf', mime_type: 'application/pdf', size_bytes: 215_400 },
      ],
      published_at: minsAgo(180),
      deadline_at: hoursFromNow(18),
      stats: { eligible_count: 48, read_count: 41, acknowledged_count: 35, completed_count: 14 },
    },
    {
      id: 'ntc-2',
      title: 'Assignment 03: Relational Schema Normalization (3NF & BCNF)',
      body: 'Submit your ER diagram PDF and normalized MySQL 8.4 DDL scripts via the Assessments portal.',
      notice_type: 'assignment',
      priority: 'high',
      status: 'published',
      is_pinned: false,
      requires_acknowledgement: false,
      cancellation_reason: null,
      cancelled_at: null,
      course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
      target_groups: [{ id: 'grp-cse331', name: 'CSE331 · Database Systems (Sec 61_B)', type: 'course_group' }],
      attachments: [],
      published_at: minsAgo(420),
      deadline_at: hoursFromNow(36),
      stats: { eligible_count: 48, read_count: 44, acknowledged_count: 29, completed_count: 22 },
    },
  ];

  const teacherTasks: Array<Record<string, unknown>> = [
    {
      id: 'task-1',
      course_offering_id: 'off-cse331',
      group_id: 'grp-cse331',
      task_type: 'assignment',
      title: 'Assignment 03: Relational Schema Normalization (3NF & BCNF)',
      instructions: 'Design an ER diagram and submit normalized 3NF/BCNF MySQL 8.4 DDL scripts + PDF report.',
      max_score: '20',
      weight_percentage: '10',
      due_at: hoursFromNow(36),
      late_submission_allowed: true,
      late_cutoff_at: hoursFromNow(60),
      status: 'published',
      submissions_count: 2,
      graded_submissions_count: 1,
      course_offering: {
        id: 'off-cse331',
        section_code: '61_B',
        course: { code: 'CSE331', title: 'Database Management Systems' },
      },
    },
    {
      id: 'task-2',
      course_offering_id: 'off-cse332',
      group_id: 'grp-cse332',
      task_type: 'presentation',
      title: 'Sprint 2 Architecture & Live Demo Presentation Deck',
      instructions: 'Upload team slide deck (PDF/PPTX) with sequence diagrams and API specs.',
      max_score: '15',
      weight_percentage: '10',
      due_at: hoursFromNow(96),
      late_submission_allowed: false,
      late_cutoff_at: null,
      status: 'published',
      submissions_count: 1,
      graded_submissions_count: 0,
      course_offering: {
        id: 'off-cse332',
        section_code: '61_B',
        course: { code: 'CSE332', title: 'Software Engineering' },
      },
    },
  ];

  const submissionsByTask: Record<string, Array<Record<string, unknown>>> = {
    'task-1': [
      {
        id: 'sub-101',
        attempt_number: 1,
        submission_text: 'Attached normalized BCNF SQL schema and ER diagram PDF covering all 30 UniChat tables.',
        status: 'submitted',
        is_late: false,
        submitted_at: minsAgo(65),
        score: null,
        feedback: null,
        graded_at: null,
        graded_by: null,
        student: { name: 'Riyad Hasan', email: 'student@diu.edu.bd', student_id: '221-15-5120', batch_code: '61' },
        files: [{ id: 'sf-101', file_object_id: 'file-101', original_name: 'Riyad_BCNF_Schema.pdf', mime_type: 'application/pdf', size_bytes: 890_000 }],
      },
      {
        id: 'sub-102',
        attempt_number: 1,
        submission_text: 'Completed 3NF and BCNF decomposition proofs with sample queries.',
        status: 'graded',
        is_late: false,
        submitted_at: minsAgo(240),
        score: '19',
        feedback: 'Very clean lossless-join decomposition proof!',
        graded_at: minsAgo(110),
        graded_by: 'Dr. Farhana Rahman',
        student: { name: 'Nusrat Jahan', email: 'nusrat@diu.edu.bd', student_id: '221-15-5104', batch_code: '61' },
        files: [],
      },
    ],
    'task-2': [
      {
        id: 'sub-201',
        attempt_number: 1,
        submission_text: 'Team 04 Sprint 2 slides ready for Thursday slot.',
        status: 'submitted',
        is_late: false,
        submitted_at: minsAgo(190),
        score: null,
        feedback: null,
        graded_at: null,
        graded_by: null,
        student: { name: 'Riyad Hasan', email: 'student@diu.edu.bd', student_id: '221-15-5120', batch_code: '61' },
        files: [{ id: 'sf-201', file_object_id: 'file-201', original_name: 'Team04_Sprint2_Architecture.pdf', mime_type: 'application/pdf', size_bytes: 2_340_000 }],
      },
    ],
  };

  const conversations: Array<Record<string, unknown>> = [
    {
      conversation_id: 'conv-teacher-1',
      type: 'direct',
      group: null,
      participants: [
        {
          membership_id: STUDENT_1_MEM_ID,
          user_id: '01JUSR00000000000000000001',
          name: 'Riyad Hasan',
          avatar_file_id: null,
          role: 'student',
          student_id: '221-15-5120',
          batch_code: '61',
          section_code: '61_B',
          department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
          shared_courses: [{ code: 'CSE331', title: 'Database Management Systems', section_code: '61_B' }],
          presence: { status: 'online', is_online: true, last_seen_at: nowIso, last_seen_label: 'Active now', availability_status: 'available', active_connections: 1 },
        },
      ],
      unread_count: 1,
      is_muted: false,
      is_pinned: true,
      last_read_message_id: 'msg-t1-1',
      last_message: {
        id: 'msg-t1-2',
        message_type: 'text',
        body: 'Wa Alaikum Assalam Ma’am! Should we upload both the ER diagram PDF and the SQL migration file in Tasks?',
        sender_membership_id: STUDENT_1_MEM_ID,
        created_at: minsAgo(6),
      },
      last_message_at: minsAgo(6),
    },
    {
      conversation_id: 'conv-student-2',
      type: 'direct',
      group: null,
      participants: [
        {
          membership_id: STUDENT_2_MEM_ID,
          user_id: '01JUSR00000000000000000004',
          name: 'Tanvir Ahmed',
          avatar_file_id: null,
          role: 'student',
          student_id: '221-15-5134',
          batch_code: '61',
          section_code: '61_B',
          department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
          shared_courses: [{ code: 'CSE331', title: 'Database Management Systems', section_code: '61_B' }],
          presence: { status: 'offline', is_online: false, last_seen_at: minsAgo(22), last_seen_label: 'Active 22 minutes ago', availability_status: 'available', active_connections: 0 },
        },
      ],
      unread_count: 0,
      is_muted: false,
      is_pinned: false,
      last_read_message_id: 'msg-s2-1',
      last_message: {
        id: 'msg-s2-1',
        message_type: 'text',
        body: 'Thank you Ma’am, I will attend office hours tomorrow at 11:30 AM.',
        sender_membership_id: STUDENT_2_MEM_ID,
        created_at: minsAgo(115),
      },
      last_message_at: minsAgo(115),
    },
  ];

  const messagesByConv: Record<string, Array<Record<string, unknown>>> = {
    'conv-teacher-1': [
      {
        id: 'msg-t1-1',
        conversation_id: 'conv-teacher-1',
        sender_membership_id: TEACHER_MEM_ID,
        message_type: 'text',
        body: 'Assalamu Alaikum! Please review the normalization rubric attached to CSE331 Lab 04.',
        reply_to_message_id: null,
        is_pinned: true,
        edited_at: null,
        created_at: minsAgo(42),
        read_receipts_count: 1,
        sender: { id: TEACHER_MEM_ID, primary_role: { id: 'r-t', slug: 'teacher' }, user: { id: TEACHER_USER_ID, name: 'Dr. Farhana Rahman', avatar_file_id: null } },
        reactions_summary: [{ emoji: '👍', count: 1, membership_ids: [STUDENT_1_MEM_ID], users: [{ membership_id: STUDENT_1_MEM_ID, name: 'Riyad Hasan' }] }],
      },
      {
        id: 'msg-t1-2',
        conversation_id: 'conv-teacher-1',
        sender_membership_id: STUDENT_1_MEM_ID,
        message_type: 'text',
        body: 'Wa Alaikum Assalam Ma’am! Should we upload both the ER diagram PDF and the SQL migration file in Tasks?',
        reply_to_message_id: 'msg-t1-1',
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(6),
        read_receipts_count: 1,
        sender: { id: STUDENT_1_MEM_ID, primary_role: { id: 'r-s', slug: 'student' }, user: { id: '01JUSR00000000000000000001', name: 'Riyad Hasan', avatar_file_id: null } },
        reactions_summary: [],
      },
    ],
    'conv-student-2': [
      {
        id: 'msg-s2-1',
        conversation_id: 'conv-student-2',
        sender_membership_id: STUDENT_2_MEM_ID,
        message_type: 'text',
        body: 'Thank you Ma’am, I will attend office hours tomorrow at 11:30 AM.',
        reply_to_message_id: null,
        is_pinned: false,
        edited_at: null,
        created_at: minsAgo(115),
        read_receipts_count: 1,
        sender: { id: STUDENT_2_MEM_ID, primary_role: { id: 'r-s', slug: 'student' }, user: { id: '01JUSR00000000000000000004', name: 'Tanvir Ahmed', avatar_file_id: null } },
        reactions_summary: [],
      },
    ],
  };

  return {
    teacherNotices,
    teacherTasks,
    submissionsByTask,
    conversations,
    messagesByConv,
    departments: [
      { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE', is_active: true },
      { id: 'dept-swe', code: 'SWE', name: 'Software Engineering', short_name: 'SWE', is_active: true },
      { id: 'dept-eee', code: 'EEE', name: 'Electrical & Electronic Engineering', short_name: 'EEE', is_active: true },
    ],
    programs: [
      { id: 'prog-bsc-cse', code: 'BSC-CSE', name: 'B.Sc. in Computer Science & Engineering', degree_level: 'undergraduate', duration_years: 4, department: { code: 'CSE', name: 'Computer Science & Engineering' } },
      { id: 'prog-bsc-swe', code: 'BSC-SWE', name: 'B.Sc. in Software Engineering', degree_level: 'undergraduate', duration_years: 4, department: { code: 'SWE', name: 'Software Engineering' } },
    ],
    academicYears: [
      { id: 'ay-2026', code: 'AY-2026', name: 'Academic Year 2026', is_current: true },
    ],
    semesters: [
      { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026', starts_on: '2026-01-15', ends_on: '2026-05-30', is_current: true, academic_year: { code: 'AY-2026', name: 'Academic Year 2026' } },
    ],
    courses: [
      { id: 'c-331', code: 'CSE331', title: 'Database Management Systems', credits: 3, department: { code: 'CSE', name: 'Computer Science & Engineering' } },
      { id: 'c-332', code: 'CSE332', title: 'Software Engineering', credits: 3, department: { code: 'CSE', name: 'Computer Science & Engineering' } },
      { id: 'c-333', code: 'CSE333', title: 'Computer Networks', credits: 3, department: { code: 'CSE', name: 'Computer Science & Engineering' } },
    ],
    offerings: [
      {
        id: 'off-cse331',
        section_code: '61_B',
        batch_code: '61',
        room_code: 'AB4-502',
        enrollments_count: 48,
        tasks_count: 2,
        lead_teacher_membership_id: TEACHER_MEM_ID,
        course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
        semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' },
        lead_teacher: { id: TEACHER_MEM_ID, user: { name: 'Dr. Farhana Rahman' } },
        groups: [{ id: 'grp-cse331', name: 'CSE331 · Database Systems (Sec 61_B)', type: 'course_group', member_count: 48 }],
      },
      {
        id: 'off-cse332',
        section_code: '61_B',
        batch_code: '61',
        room_code: 'AB4-410',
        enrollments_count: 46,
        tasks_count: 1,
        lead_teacher_membership_id: TEACHER_MEM_ID,
        course: { id: 'c-332', code: 'CSE332', title: 'Software Engineering' },
        semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' },
        lead_teacher: { id: TEACHER_MEM_ID, user: { name: 'Dr. Farhana Rahman' } },
        groups: [{ id: 'grp-cse332', name: 'CSE332 · Software Engineering (61_B)', type: 'course_group', member_count: 46 }],
      },
    ],
    verifications: [
      {
        id: 'vr-101',
        requested_role_slug: 'student',
        submitted_identifier: '222-15-5419',
        status: 'pending',
        id_card_file_id: 'file-id-101',
        review_notes: null,
        created_at: minsAgo(45),
        membership: {
          user: { name: 'Sadia Afrin', email: 'sadia222@diu.edu.bd', phone: '+8801811223344' },
          student_profile: { student_id: '222-15-5419', batch_code: '62' },
          teacher_profile: null,
        },
      },
      {
        id: 'vr-102',
        requested_role_slug: 'teacher',
        submitted_identifier: 'DIU-FAC-0492',
        status: 'pending',
        id_card_file_id: 'file-id-102',
        review_notes: null,
        created_at: minsAgo(190),
        membership: {
          user: { name: 'Mehedi Hasan', email: 'mehedi.cse@diu.edu.bd', phone: '+8801799887766' },
          student_profile: null,
          teacher_profile: { employee_id: 'DIU-FAC-0492', designation: 'Lecturer' },
        },
      },
    ],
    teachers: [
      { id: TEACHER_MEM_ID, status: 'approved', institutional_email: 'teacher@diu.edu.bd', user: { id: TEACHER_USER_ID, name: 'Dr. Farhana Rahman', email: 'teacher@diu.edu.bd', phone: '+8801711002233' }, teacher_profile: { employee_id: 'DIU-FAC-0118', designation: 'Associate Professor', department: { code: 'CSE', name: 'Computer Science & Engineering' } } },
      { id: 'mem-t2', status: 'approved', institutional_email: 'mahmudul@diu.edu.bd', user: { id: 'u-t2', name: 'Prof. Mahmudul Hasan', email: 'mahmudul@diu.edu.bd', phone: '+8801711004455' }, teacher_profile: { employee_id: 'DIU-FAC-0204', designation: 'Assistant Professor', department: { code: 'CSE', name: 'Computer Science & Engineering' } } },
    ],
    students: [
      { id: STUDENT_1_MEM_ID, status: 'approved', institutional_email: 'student@diu.edu.bd', user: { id: 'u-s1', name: 'Riyad Hasan', email: 'student@diu.edu.bd', phone: '+8801712345678' }, student_profile: { student_id: '221-15-5120', batch_code: '61', section_code: '61_B', department: { code: 'CSE', name: 'Computer Science & Engineering' } } },
      { id: STUDENT_2_MEM_ID, status: 'approved', institutional_email: 'tanvir@diu.edu.bd', user: { id: 'u-s2', name: 'Tanvir Ahmed', email: 'tanvir@diu.edu.bd', phone: '+8801722334455' }, student_profile: { student_id: '221-15-5134', batch_code: '61', section_code: '61_B', department: { code: 'CSE', name: 'Computer Science & Engineering' } } },
    ],
    groups: [
      { id: 'grp-cse331', name: 'CSE331 · Database Systems (Sec 61_B)', type: 'course_group', member_count: 48, is_read_only: false, is_private: false, join_policy: 'open' },
      { id: 'grp-cse332', name: 'CSE332 · Software Engineering (61_B)', type: 'course_group', member_count: 46, is_read_only: false, is_private: false, join_policy: 'open' },
      { id: 'grp-official-cse', name: 'DIU CSE Official Notices', type: 'official_announcement', member_count: 1420, is_read_only: true, is_private: false, join_policy: 'open' },
    ],
    routines: [
      {
        id: 'rt-spring-2026',
        title: 'Spring 2026 · CSE 61st Batch Master Routine',
        description: 'Official semester timetable for CSE Section 61_B with conflict validation.',
        status: 'published',
        semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' },
        department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
        entries_count: 3,
        entries: [
          { id: 're-1', course_offering_id: 'off-cse331', section_code: '61_B', day_of_week: 'sunday', start_time: '09:00', end_time: '10:30', room_number: 'AB4-502', building: 'Academic Building 4', entry_type: 'lecture', conflict_override_reason: null, course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' }, teacher: { id: TEACHER_MEM_ID, user: { name: 'Dr. Farhana Rahman' } } },
          { id: 're-2', course_offering_id: 'off-cse332', section_code: '61_B', day_of_week: 'sunday', start_time: '11:00', end_time: '12:30', room_number: 'AB4-410', building: 'Academic Building 4', entry_type: 'lecture', conflict_override_reason: null, course: { id: 'c-332', code: 'CSE332', title: 'Software Engineering' }, teacher: { id: 'mem-t2', user: { name: 'Prof. Mahmudul Hasan' } } },
          { id: 're-3', course_offering_id: 'off-cse331', section_code: '61_B', day_of_week: 'wednesday', start_time: '09:00', end_time: '10:30', room_number: 'AB4-502', building: 'Academic Building 4', entry_type: 'lecture', conflict_override_reason: null, course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' }, teacher: { id: TEACHER_MEM_ID, user: { name: 'Dr. Farhana Rahman' } } },
        ],
      },
    ],
    calendarEvents: [
      { id: 'ev-1', event_type: 'university_event', title: 'DIU Annual TechFest & Project Showcase 2026', location: 'DIU Auditorium', starts_at: hoursFromNow(120) },
      { id: 'ev-2', event_type: 'midterm_exam', title: 'Spring 2026 Midterm Exam Week Begins', location: 'Academic Building 4', starts_at: hoursFromNow(240) },
    ],
    reports: [
      {
        id: 'rep-1',
        target_type: 'message',
        target_id: 'msg-998',
        reason: 'Off-topic promotional spam in CSE331 course chat',
        details: 'Repeated external promotional links posted during quiz discussion.',
        status: 'open',
        resolution_notes: null,
        created_at: minsAgo(80),
        university: { id: UNIV_ID, code: 'DIU', name: 'Daffodil International University' },
        reporter: { user: { name: 'Nusrat Jahan (CR)', email: 'nusrat@diu.edu.bd' } },
      },
    ],
    universities: [
      { id: UNIV_ID, code: 'DIU', slug: 'diu', name: 'Daffodil International University', short_name: 'DIU', primary_domain: 'diu.edu.bd', default_timezone: 'Asia/Dhaka', is_active: true, departments_count: 14, memberships_count: 1842, groups_count: 96 },
      { id: 'univ-nsu', code: 'NSU', slug: 'nsu', name: 'North South University', short_name: 'NSU', primary_domain: 'northsouth.edu', default_timezone: 'Asia/Dhaka', is_active: true, departments_count: 11, memberships_count: 1210, groups_count: 64 },
      { id: 'univ-bracu', code: 'BRACU', slug: 'bracu', name: 'BRAC University', short_name: 'BRACU', primary_domain: 'bracu.ac.bd', default_timezone: 'Asia/Dhaka', is_active: true, departments_count: 9, memberships_count: 940, groups_count: 52 },
    ],
    globalUsers: [
      { id: TEACHER_USER_ID, name: 'Dr. Farhana Rahman', email: 'teacher@diu.edu.bd', phone: '+8801711002233', status: 'approved', is_super_admin: true, last_login_at: nowIso, memberships: [{ id: TEACHER_MEM_ID, university_code: 'DIU', role: 'teacher', status: 'approved' }] },
      { id: 'u-s1', name: 'Riyad Hasan', email: 'student@diu.edu.bd', phone: '+8801712345678', status: 'approved', is_super_admin: false, last_login_at: minsAgo(4), memberships: [{ id: STUDENT_1_MEM_ID, university_code: 'DIU', role: 'student', status: 'approved' }] },
      { id: 'u-adm', name: 'Tariqul Islam', email: 'admin@diu.edu.bd', phone: '+8801711998877', status: 'approved', is_super_admin: false, last_login_at: minsAgo(35), memberships: [{ id: 'mem-adm', university_code: 'DIU', role: 'university_admin', status: 'approved' }] },
    ],
    admins: [
      { membership_id: 'mem-adm', status: 'approved', role: 'university_admin', role_name: 'University Admin', user: { id: 'u-adm', name: 'Tariqul Islam', email: 'admin@diu.edu.bd', status: 'approved' }, university: { id: UNIV_ID, code: 'DIU', name: 'Daffodil International University' } },
      { membership_id: TEACHER_MEM_ID, status: 'approved', role: 'department_admin', role_name: 'Department Admin', user: { id: TEACHER_USER_ID, name: 'Dr. Farhana Rahman', email: 'teacher@diu.edu.bd', status: 'approved' }, university: { id: UNIV_ID, code: 'DIU', name: 'Daffodil International University' } },
    ],
    settings: [
      { key: 'platform.default_timezone', group: 'general', value: 'Asia/Dhaka', description: 'Default display timezone across portals' },
      { key: 'auth.otp_ttl_minutes', group: 'security', value: 10, description: 'Email OTP validity duration in minutes' },
      { key: 'uploads.max_attachment_mb', group: 'storage', value: 25, description: 'Max private attachment upload size (MB)' },
      { key: 'messaging.rate_limit_per_min', group: 'messaging', value: 60, description: 'Maximum chat messages per user per minute' },
    ],
  };
}

function getAdminState(): AdminDemoState {
  if (!cachedAdminState) cachedAdminState = createAdminState();
  return cachedAdminState;
}

function buildTeacherRoutine() {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const today = dhakaTodayDayName();
  const currentTime = dhakaCurrentTimeHHMM();
  const entries = [
    { id: 'tr-1', academic_routine_id: 'rt-spring-2026', routine_title: 'Spring 2026 Teaching Load', semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' }, course_offering_id: 'off-cse331', course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' }, section_code: '61_B', day_of_week: 'sunday', start_time: '09:00', end_time: '10:30', start_minutes: 540, end_minutes: 630, duration_minutes: 90, room_number: 'AB4-502', building: 'Academic Building 4', entry_type: 'lecture', notes: null, teacher: { membership_id: TEACHER_MEM_ID, name: 'Dr. Farhana Rahman', designation: 'Associate Professor', office_room: 'AB4-708' } },
    { id: 'tr-2', academic_routine_id: 'rt-spring-2026', routine_title: 'Spring 2026 Teaching Load', semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' }, course_offering_id: 'off-cse331', course: { id: 'c-331', code: 'CSE331L', title: 'Database Systems Lab' }, section_code: '61_B', day_of_week: 'monday', start_time: '11:00', end_time: '13:00', start_minutes: 660, end_minutes: 780, duration_minutes: 120, room_number: 'LAB-204', building: 'Knowledge Tower', entry_type: 'lab', notes: null, teacher: { membership_id: TEACHER_MEM_ID, name: 'Dr. Farhana Rahman', designation: 'Associate Professor', office_room: 'AB4-708' } },
    { id: 'tr-3', academic_routine_id: 'rt-spring-2026', routine_title: 'Spring 2026 Teaching Load', semester: { id: 'sem-sp26', code: 'SP26', name: 'Spring 2026' }, course_offering_id: 'off-cse331', course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' }, section_code: '61_B', day_of_week: 'wednesday', start_time: '09:00', end_time: '10:30', start_minutes: 540, end_minutes: 630, duration_minutes: 90, room_number: 'AB4-502', building: 'Academic Building 4', entry_type: 'lecture', notes: null, teacher: { membership_id: TEACHER_MEM_ID, name: 'Dr. Farhana Rahman', designation: 'Associate Professor', office_room: 'AB4-708' } },
  ];
  const weekly_grid: Record<string, typeof entries> = {};
  for (const d of days) weekly_grid[d] = entries.filter((e) => e.day_of_week === d);
  const todayClasses = weekly_grid[today]?.length ? weekly_grid[today] : [entries[0]];
  return {
    display_timezone: 'Asia/Dhaka',
    server_now_utc: new Date().toISOString(),
    today_day: today,
    current_time_local: currentTime,
    current_class: null,
    next_class: { ...entries[0], starts_in_minutes: 95, day_offset: 0 },
    today_classes: todayClasses,
    weekly_grid,
    breaks_by_day: {},
    total_classes: entries.length,
    entries,
  };
}

export async function handleDemoAdminRequest<T>(
  rawPath: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const s = getAdminState();
  const method = (options.method ?? 'GET').toUpperCase();
  const [pathname = '', queryStr = ''] = rawPath.split('?');
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const params = new URLSearchParams(queryStr);
  const body = parseBody(options.body);

  // AUTH
  if (path === '/auth/me') {
    return ok({
      user: {
        id: TEACHER_USER_ID,
        name: 'Dr. Farhana Rahman',
        email: 'teacher@diu.edu.bd',
        phone: '+8801711002233',
        status: 'approved',
        is_super_admin: true,
        preferred_timezone: 'Asia/Dhaka',
      },
      memberships: [
        {
          id: TEACHER_MEM_ID,
          university_id: UNIV_ID,
          university: { id: UNIV_ID, code: 'DIU', slug: 'diu', name: 'Daffodil International University', short_name: 'DIU' },
          role: 'teacher',
          additional_roles: ['university_admin'],
          status: 'approved',
        },
        {
          id: 'mem-diu-admin',
          university_id: UNIV_ID,
          university: { id: UNIV_ID, code: 'DIU', slug: 'diu', name: 'Daffodil International University', short_name: 'DIU' },
          role: 'university_admin',
          additional_roles: [],
          status: 'approved',
        },
      ],
    }) as ApiResponse<T>;
  }

  if (path === '/auth/login' && method === 'POST') {
    if (typeof window !== 'undefined') window.sessionStorage.removeItem('unichat_admin_demo_signed_out');
    return ok({ token: DEMO_ADMIN_TOKEN }) as ApiResponse<T>;
  }
  if (path === '/auth/logout') {
    if (typeof window !== 'undefined') window.sessionStorage.setItem('unichat_admin_demo_signed_out', '1');
    return ok({ logged_out: true }) as ApiResponse<T>;
  }
  if (path.startsWith('/presence/')) return ok({ status: 'online' }) as ApiResponse<T>;

  // TEACHER PORTAL
  if (path === '/teacher/courses') return ok(s.offerings) as ApiResponse<T>;
  if (/^\/teacher\/courses\/[^/]+\/students$/.test(path)) {
    const offId = path.split('/')[3];
    const off = s.offerings.find((o) => o.id === offId) ?? s.offerings[0];
    return ok({
      course_offering: off,
      student_count: 2,
      students: [
        { enrollment_id: 'enr-1', name: 'Riyad Hasan', email: 'student@diu.edu.bd', student_id: '221-15-5120', batch_code: '61', status: 'active', enrolled_at: '2026-01-16T08:00:00Z' },
        { enrollment_id: 'enr-2', name: 'Tanvir Ahmed', email: 'tanvir@diu.edu.bd', student_id: '221-15-5134', batch_code: '61', status: 'active', enrolled_at: '2026-01-16T08:05:00Z' },
      ],
    }) as ApiResponse<T>;
  }

  if (path === '/routines/teacher') return ok(buildTeacherRoutine()) as ApiResponse<T>;
  if (path === '/groups/my') return ok(s.groups) as ApiResponse<T>;

  if (path === '/teacher/notices') return ok(s.teacherNotices) as ApiResponse<T>;
  if (/^\/teacher\/notices\/[^/]+\/stats$/.test(path)) {
    const nid = path.split('/')[3];
    const ntc = s.teacherNotices.find((n) => n.id === nid) ?? s.teacherNotices[0]!;
    return ok({
      notice: { id: ntc.id, title: ntc.title, notice_type: ntc.notice_type, status: ntc.status },
      summary: { eligible_count: 48, read_count: 41, unread_count: 7, read_percentage: 85.4, acknowledged_count: 35, completed_count: 14 },
      recipients: [
        { membership_id: STUDENT_1_MEM_ID, name: 'Riyad Hasan', email: 'student@diu.edu.bd', student_id: '221-15-5120', is_read: true, read_at: minsAgo(25), is_acknowledged: true, is_completed: false },
        { membership_id: STUDENT_2_MEM_ID, name: 'Tanvir Ahmed', email: 'tanvir@diu.edu.bd', student_id: '221-15-5134', is_read: false, read_at: null, is_acknowledged: false, is_completed: false },
      ],
    }) as ApiResponse<T>;
  }
  if (path === '/notices' && method === 'POST') {
    const targetIds = Array.isArray(body.target_group_ids) ? (body.target_group_ids as string[]) : ['grp-cse331'];
    const newNotice = {
      id: `ntc-${Date.now()}`,
      title: String(body.title || 'New Academic Notice'),
      body: String(body.body || ''),
      notice_type: String(body.notice_type || 'general_notice'),
      priority: String(body.priority || 'normal'),
      status: 'published',
      is_pinned: Boolean(body.is_pinned),
      requires_acknowledgement: Boolean(body.requires_acknowledgement),
      course: { id: 'c-331', code: 'CSE331', title: 'Database Management Systems' },
      target_groups: s.groups.filter((g) => targetIds.includes(String(g.id))),
      attachments: [],
      published_at: new Date().toISOString(),
      deadline_at: typeof body.deadline_at === 'string' && body.deadline_at ? body.deadline_at : null,
      stats: { eligible_count: 48, read_count: 1, acknowledged_count: 0, completed_count: 0 },
    };
    s.teacherNotices = [newNotice, ...s.teacherNotices];
    return ok(newNotice) as ApiResponse<T>;
  }
  if (/^\/notices\/[^/]+$/.test(path) && method === 'PATCH') {
    const nid = path.split('/')[2];
    s.teacherNotices = s.teacherNotices.map((n) => (n.id === nid ? { ...n, ...body } : n));
    return ok({ updated: true }) as ApiResponse<T>;
  }
  if (/^\/notices\/[^/]+\/cancel$/.test(path) && method === 'POST') {
    const nid = path.split('/')[2];
    s.teacherNotices = s.teacherNotices.map((n) =>
      n.id === nid ? { ...n, status: 'cancelled', cancelled_at: new Date().toISOString(), cancellation_reason: String(body.reason || 'Cancelled by instructor') } : n,
    );
    return ok({ cancelled: true }) as ApiResponse<T>;
  }

  if (path === '/teacher/tasks') {
    if (method === 'POST') {
      const off = s.offerings.find((o) => o.id === body.course_offering_id) ?? s.offerings[0];
      const newTask = {
        id: `task-${Date.now()}`,
        course_offering_id: String(body.course_offering_id || 'off-cse331'),
        group_id: body.group_id ?? null,
        task_type: String(body.task_type || 'assignment'),
        title: String(body.title || 'New Assessment'),
        instructions: body.instructions ?? null,
        max_score: String(body.max_score ?? '20'),
        weight_percentage: body.weight_percentage ? String(body.weight_percentage) : null,
        due_at: String(body.due_at || hoursFromNow(72)),
        late_submission_allowed: Boolean(body.late_submission_allowed),
        late_cutoff_at: body.late_cutoff_at ?? null,
        status: String(body.status || 'published'),
        submissions_count: 0,
        graded_submissions_count: 0,
        course_offering: off,
      };
      s.teacherTasks = [newTask, ...s.teacherTasks];
      s.submissionsByTask[newTask.id] = [];
      return ok(newTask) as ApiResponse<T>;
    }
    return ok(s.teacherTasks) as ApiResponse<T>;
  }
  if (/^\/teacher\/tasks\/[^/]+$/.test(path)) {
    const tid = path.split('/')[3];
    if (method === 'PATCH') {
      s.teacherTasks = s.teacherTasks.map((t) => (t.id === tid ? { ...t, ...body } : t));
      return ok({ updated: true }) as ApiResponse<T>;
    }
    if (method === 'DELETE') {
      s.teacherTasks = s.teacherTasks.filter((t) => t.id !== tid);
      return ok({ deleted: true }) as ApiResponse<T>;
    }
  }
  if (/^\/teacher\/tasks\/[^/]+\/submissions$/.test(path)) {
    const tid = path.split('/')[3] ?? '';
    return ok({ submissions: s.submissionsByTask[tid] ?? [] }) as ApiResponse<T>;
  }
  if (/^\/teacher\/submissions\/[^/]+\/grade$/.test(path) && method === 'POST') {
    const sid = path.split('/')[3];
    for (const tid of Object.keys(s.submissionsByTask)) {
      s.submissionsByTask[tid] = (s.submissionsByTask[tid] ?? []).map((sub) =>
        sub.id === sid
          ? { ...sub, status: 'graded', score: String(body.score ?? '18'), feedback: String(body.feedback ?? ''), graded_at: new Date().toISOString(), graded_by: 'Dr. Farhana Rahman' }
          : sub,
      );
    }
    return ok({ graded: true }) as ApiResponse<T>;
  }

  // TEACHER MESSAGING
  if (path === '/conversations') return okPaginated(s.conversations) as ApiResponse<T>;
  const cProf = path.match(/^\/conversations\/([^/]+)\/profile$/);
  if (cProf) {
    const cid = cProf[1]!;
    const conv = s.conversations.find((c) => c.conversation_id === cid) ?? s.conversations[0]!;
    const peer = ((conv.participants as Array<Record<string, unknown>>)[0] ?? {}) as Record<string, unknown>;
    return ok({
      type: 'direct',
      conversation_id: cid,
      preferences: { is_pinned: Boolean(conv.is_pinned), is_muted: Boolean(conv.is_muted), is_archived: false },
      peer: {
        ...peer,
        university: { id: UNIV_ID, code: 'DIU', name: 'Daffodil International University', short_name: 'DIU' },
        availability_status: 'available',
        is_blocked_by_me: false,
        has_blocked_me: false,
        student: {
          department: { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering', short_name: 'CSE' },
          program: { id: 'prog-bsc-cse', code: 'BSC-CSE', name: 'B.Sc. in CSE' },
          batch_code: peer.batch_code ?? '61',
          section_code: peer.section_code ?? '61_B',
          student_id: peer.student_id ?? '221-15-5120',
          academic_status: 'active',
        },
      },
      shared_attachments: [],
    }) as ApiResponse<T>;
  }
  const cMsgs = path.match(/^\/conversations\/([^/]+)\/messages$/);
  if (cMsgs) {
    const cid = cMsgs[1]!;
    const msgs = s.messagesByConv[cid] ?? [];
    if (method === 'GET') return okPaginated(msgs) as ApiResponse<T>;
    if (method === 'POST') {
      const nowIso = new Date().toISOString();
      const newMsg = {
        id: `msg-t-${Date.now()}`,
        conversation_id: cid,
        sender_membership_id: TEACHER_MEM_ID,
        message_type: 'text',
        body: String(body.body || ''),
        reply_to_message_id: body.reply_to_message_id ?? null,
        is_pinned: false,
        edited_at: null,
        created_at: nowIso,
        read_receipts_count: 1,
        sender: { id: TEACHER_MEM_ID, primary_role: { id: 'r-t', slug: 'teacher' }, user: { id: TEACHER_USER_ID, name: 'Dr. Farhana Rahman', avatar_file_id: null } },
        reactions_summary: [],
      };
      s.messagesByConv[cid] = [...msgs, newMsg];
      return ok(newMsg) as ApiResponse<T>;
    }
  }
  if (/^\/conversations\/[^/]+\/read$/.test(path)) {
    const cid = path.split('/')[2];
    s.conversations = s.conversations.map((c) => (c.conversation_id === cid ? { ...c, unread_count: 0 } : c));
    return ok({ read: true }) as ApiResponse<T>;
  }
  if (/^\/conversations\/[^/]+\/preferences$/.test(path)) {
    return ok({ is_pinned: Boolean(body.is_pinned), is_muted: Boolean(body.is_muted) }) as ApiResponse<T>;
  }
  if (/^\/conversations\/[^/]+\/messages\/[^/]+\/reactions$/.test(path)) {
    return ok({ reactions_summary: [{ emoji: String(body.emoji || '👍'), count: 1, membership_ids: [TEACHER_MEM_ID], users: [{ membership_id: TEACHER_MEM_ID, name: 'Dr. Farhana Rahman' }] }] }) as ApiResponse<T>;
  }

  // UNIVERSITY ADMIN PORTAL
  if (path === '/admin/dashboard') {
    return ok({
      university_id: UNIV_ID,
      metrics: {
        departments: s.departments.length,
        programs: s.programs.length,
        semesters: s.semesters.length,
        courses: s.courses.length,
        course_offerings: s.offerings.length,
        teachers: s.teachers.length,
        students: s.students.length,
        pending_verifications: s.verifications.filter((v) => v.status === 'pending').length,
        groups: s.groups.length,
        published_notices: s.teacherNotices.length,
        upcoming_events: s.calendarEvents.length,
        open_reports: s.reports.filter((r) => r.status === 'open').length,
      },
      recent_activity: [
        { id: 'act-1', action: 'routine.published', actor: { name: 'Tariqul Islam', email: 'admin@diu.edu.bd' }, ip_address: '103.48.16.42', created_at: minsAgo(35) },
        { id: 'act-2', action: 'verification.approved', actor: { name: 'Tariqul Islam', email: 'admin@diu.edu.bd' }, ip_address: '103.48.16.42', created_at: minsAgo(140) },
      ],
    }) as ApiResponse<T>;
  }

  if (path === '/departments') {
    if (method === 'POST') {
      const row = { id: `dept-${Date.now()}`, code: String(body.code || 'NEW'), name: String(body.name || 'Department'), short_name: body.code ?? null, is_active: true };
      s.departments = [row, ...s.departments];
      return ok(row) as ApiResponse<T>;
    }
    return ok(s.departments) as ApiResponse<T>;
  }
  if (path === '/programs') {
    if (method === 'POST') {
      const row = { id: `prog-${Date.now()}`, code: String(body.code || 'PROG'), name: String(body.name || 'Program'), degree_level: String(body.degree_level || 'undergraduate'), duration_years: Number(body.duration_years || 4), department: s.departments[0] };
      s.programs = [row, ...s.programs];
      return ok(row) as ApiResponse<T>;
    }
    return ok(s.programs) as ApiResponse<T>;
  }
  if (path === '/academic-years') return ok(s.academicYears) as ApiResponse<T>;
  if (path === '/semesters') {
    if (method === 'POST') {
      const row = { id: `sem-${Date.now()}`, code: String(body.code || 'FA26'), name: String(body.name || 'Fall 2026'), starts_on: String(body.starts_on || '2026-09-01'), ends_on: String(body.ends_on || '2026-12-30'), is_current: false, academic_year: s.academicYears[0] };
      s.semesters = [row, ...s.semesters];
      return ok(row) as ApiResponse<T>;
    }
    return ok(s.semesters) as ApiResponse<T>;
  }
  if (path === '/courses') {
    if (method === 'POST') {
      const row = { id: `c-${Date.now()}`, code: String(body.code || 'CSE401'), title: String(body.title || 'New Course'), credits: Number(body.credits || 3), department: s.departments[0] };
      s.courses = [row, ...s.courses];
      return ok(row) as ApiResponse<T>;
    }
    return okPaginated(s.courses) as ApiResponse<T>;
  }
  if (path === '/course-offerings') return okPaginated(s.offerings) as ApiResponse<T>;

  if (path === '/admin/verification-requests') {
    const st = params.get('status');
    const list = st ? s.verifications.filter((v) => v.status === st) : s.verifications;
    return okPaginated(list) as ApiResponse<T>;
  }
  if (/^\/admin\/verification-requests\/[^/]+\/(approve|reject)$/.test(path) && method === 'POST') {
    const [, , , vid, act] = path.split('/');
    s.verifications = s.verifications.map((v) =>
      v.id === vid ? { ...v, status: act === 'approve' ? 'approved' : 'rejected', review_notes: body.review_notes ?? null } : v,
    );
    return ok({ status: act === 'approve' ? 'approved' : 'rejected' }) as ApiResponse<T>;
  }

  if (path === '/admin/teachers') return okPaginated(s.teachers) as ApiResponse<T>;
  if (path === '/admin/students') return okPaginated(s.students) as ApiResponse<T>;
  if (/^\/admin\/memberships\/[^/]+\/(suspend|unsuspend)$/.test(path)) {
    const [, , , mid, act] = path.split('/');
    const next = act === 'suspend' ? 'suspended' : 'approved';
    s.teachers = s.teachers.map((r) => (r.id === mid ? { ...r, status: next } : r));
    s.students = s.students.map((r) => (r.id === mid ? { ...r, status: next } : r));
    return ok({ status: next }) as ApiResponse<T>;
  }

  if (path === '/groups') {
    if (method === 'POST') {
      const g = { id: `grp-${Date.now()}`, name: String(body.name || 'New Group'), type: String(body.type || 'course_group'), member_count: 1, is_read_only: Boolean(body.is_read_only), is_private: Boolean(body.is_private), join_policy: String(body.join_policy || 'open') };
      s.groups = [g, ...s.groups];
      return ok(g) as ApiResponse<T>;
    }
    return okPaginated(s.groups) as ApiResponse<T>;
  }
  if (path.startsWith('/groups/') && method === 'DELETE') {
    const gid = path.split('/').pop();
    s.groups = s.groups.filter((g) => g.id !== gid);
    return ok({ deleted: true }) as ApiResponse<T>;
  }

  if (path === '/routines') {
    if (method === 'POST') {
      const rt = { id: `rt-${Date.now()}`, title: String(body.title || 'New Routine'), description: body.description ?? null, status: 'draft', semester: s.semesters[0], department: s.departments[0], entries_count: 0, entries: [] };
      s.routines = [rt, ...s.routines];
      return ok(rt) as ApiResponse<T>;
    }
    return ok(s.routines) as ApiResponse<T>;
  }
  const rtDetail = path.match(/^\/routines\/([^/]+)$/);
  if (rtDetail) {
    const rid = rtDetail[1];
    if (method === 'DELETE') {
      s.routines = s.routines.filter((r) => r.id !== rid);
      return ok({ deleted: true }) as ApiResponse<T>;
    }
    const found = s.routines.find((r) => r.id === rid) ?? s.routines[0];
    return ok({ routine: found, conflicts: [] }) as ApiResponse<T>;
  }
  if (/^\/routines\/[^/]+\/publish$/.test(path) && method === 'POST') {
    const rid = path.split('/')[2];
    s.routines = s.routines.map((r) => (r.id === rid ? { ...r, status: 'published' } : r));
    return ok({ notified_users: 48 }) as ApiResponse<T>;
  }
  if (/^\/routines\/[^/]+\/entries$/.test(path) && method === 'POST') {
    const rid = path.split('/')[2];
    const off = s.offerings.find((o) => o.id === body.course_offering_id) ?? s.offerings[0]!;
    const entry = {
      id: `re-${Date.now()}`,
      course_offering_id: String(body.course_offering_id || 'off-cse331'),
      section_code: String(body.section_code || '61_B'),
      day_of_week: String(body.day_of_week || 'sunday'),
      start_time: String(body.start_time || '09:00'),
      end_time: String(body.end_time || '10:30'),
      room_number: String(body.room_number || 'AB4-502'),
      building: body.building ?? 'Academic Building 4',
      entry_type: String(body.entry_type || 'lecture'),
      conflict_override_reason: null,
      course: off.course,
      teacher: off.lead_teacher,
    };
    s.routines = s.routines.map((r) =>
      r.id === rid ? { ...r, entries: [...((r.entries as Array<unknown>) ?? []), entry], entries_count: Number(r.entries_count ?? 0) + 1 } : r,
    );
    return ok(entry) as ApiResponse<T>;
  }
  if (/^\/routines\/[^/]+\/entries\/[^/]+$/.test(path) && method === 'DELETE') {
    const [, , rid, , eid] = path.split('/');
    s.routines = s.routines.map((r) =>
      r.id === rid
        ? { ...r, entries: ((r.entries as Array<{ id: string }>) ?? []).filter((e) => e.id !== eid) }
        : r,
    );
    return ok({ deleted: true }) as ApiResponse<T>;
  }

  if (path === '/admin/announcements' && method === 'POST') return ok({ sent: true }) as ApiResponse<T>;
  if (path === '/calendar/events') {
    if (method === 'POST') {
      const ev = { id: `ev-${Date.now()}`, event_type: String(body.event_type || 'university_event'), title: String(body.title || 'Event'), location: body.location ?? null, starts_at: String(body.starts_at || hoursFromNow(48)) };
      s.calendarEvents = [ev, ...s.calendarEvents];
      return ok(ev) as ApiResponse<T>;
    }
    return ok(s.calendarEvents) as ApiResponse<T>;
  }
  if (path.startsWith('/calendar/events/') && method === 'DELETE') {
    const eid = path.split('/').pop();
    s.calendarEvents = s.calendarEvents.filter((e) => e.id !== eid);
    return ok({ deleted: true }) as ApiResponse<T>;
  }
  if (path === '/admin/reports' || path === '/super-admin/reports') {
    const st = params.get('status');
    const list = st ? s.reports.filter((r) => r.status === st) : s.reports;
    return okPaginated(list) as ApiResponse<T>;
  }
  if (/\/reports\/[^/]+\/resolve$/.test(path) && method === 'POST') {
    const rid = path.split('/')[3];
    s.reports = s.reports.map((r) =>
      r.id === rid ? { ...r, status: String(body.status || 'resolved'), resolution_notes: String(body.resolution_notes || '') } : r,
    );
    return ok({ resolved: true }) as ApiResponse<T>;
  }

  // SUPER ADMIN PORTAL
  if (path === '/super-admin/analytics') {
    return ok({
      totals: {
        universities_total: s.universities.length,
        universities_active: s.universities.filter((u) => u.is_active).length,
        users_total: 3992,
        users_last_7_days: 148,
        memberships_approved: 3824,
        memberships_pending: 42,
        memberships_suspended: 6,
        departments_total: 34,
        programs_total: 58,
        courses_total: 412,
        course_offerings_total: 680,
        course_enrollments_total: 14820,
        groups_total: 212,
        pending_verifications: s.verifications.filter((v) => v.status === 'pending').length,
      },
      universities: s.universities,
    }) as ApiResponse<T>;
  }
  if (path === '/super-admin/universities') {
    if (method === 'POST') {
      const u = { id: `univ-${Date.now()}`, code: String(body.code || 'UNI'), slug: String(body.code || 'uni').toLowerCase(), name: String(body.name || 'New University'), short_name: body.short_name ?? null, primary_domain: body.primary_domain ?? null, default_timezone: String(body.default_timezone || 'Asia/Dhaka'), is_active: true, departments_count: 0, memberships_count: 0, groups_count: 0 };
      s.universities = [u, ...s.universities];
      return ok(u) as ApiResponse<T>;
    }
    return okPaginated(s.universities) as ApiResponse<T>;
  }
  if (/^\/super-admin\/universities\/[^/]+\/status$/.test(path)) {
    const uid = path.split('/')[3];
    s.universities = s.universities.map((u) => (u.id === uid ? { ...u, is_active: !u.is_active } : u));
    return ok({ updated: true }) as ApiResponse<T>;
  }
  if (path === '/super-admin/users') return okPaginated(s.globalUsers) as ApiResponse<T>;
  if (path === '/super-admin/admins') return okPaginated(s.admins) as ApiResponse<T>;
  if (path === '/super-admin/audit-logs') {
    return okPaginated([
      { id: 'al-1', action: 'university.created', auditable_type: 'University', university: { code: 'DIU', name: 'Daffodil International University' }, actor: { name: 'Dr. Farhana Rahman', email: 'teacher@diu.edu.bd' }, ip_address: '103.48.16.42', created_at: minsAgo(40) },
      { id: 'al-2', action: 'routine.published', auditable_type: 'AcademicRoutine', university: { code: 'DIU', name: 'Daffodil International University' }, actor: { name: 'Tariqul Islam', email: 'admin@diu.edu.bd' }, ip_address: '103.48.16.42', created_at: minsAgo(110) },
    ]) as ApiResponse<T>;
  }
  if (path === '/super-admin/security-logs') {
    return okPaginated([
      { id: 'sl-1', event_type: 'auth.login', identifier_attempted: 'teacher@diu.edu.bd', succeeded: true, failure_reason: null, ip_address: '103.48.16.42', created_at: minsAgo(15) },
      { id: 'sl-2', event_type: 'auth.otp_verify', identifier_attempted: 'student@diu.edu.bd', succeeded: true, failure_reason: null, ip_address: '103.48.16.19', created_at: minsAgo(85) },
    ]) as ApiResponse<T>;
  }
  if (path === '/super-admin/settings') {
    if (method === 'PUT' && Array.isArray(body.settings)) {
      s.settings = body.settings as AdminDemoState['settings'];
    }
    return ok(s.settings) as ApiResponse<T>;
  }

  return ok({}) as ApiResponse<T>;
}

export function triggerAdminDemoDownload(filename: string): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([`UniChat Admin Live Demo File\nFile: ${filename}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
