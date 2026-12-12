export type SystemRole = 'super_admin' | 'support_operator';

export type UniversityRole =
  | 'university_admin'
  | 'department_admin'
  | 'teacher'
  | 'class_representative'
  | 'student'
  | 'staff';

export type MembershipStatus =
  | 'pending_verification'
  | 'active'
  | 'suspended'
  | 'graduated'
  | 'revoked';

export type GroupType =
  | 'direct'
  | 'course'
  | 'section'
  | 'batch'
  | 'department'
  | 'club'
  | 'announcement_channel';

export type NoticePriority = 'normal' | 'important' | 'urgent';

export type AssessmentType = 'assignment' | 'quiz' | 'presentation' | 'lab_report' | 'project';

export type CalendarEventType =
  | 'class_session'
  | 'assignment_deadline'
  | 'quiz'
  | 'presentation'
  | 'exam'
  | 'holiday'
  | 'university_event';
