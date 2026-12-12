export type Locale = 'en' | 'bn';

export interface TranslationDictionary {
  appName: string;
  tagline: string;
  nav: {
    home: string;
    chats: string;
    groups: string;
    notices: string;
    tasks: string;
    routine: string;
    planner: string;
    profile: string;
  };
  common: {
    loading: string;
    retry: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    search: string;
    send: string;
    signOut: string;
    signIn: string;
    register: string;
    noResults: string;
    switchUniversity: string;
    all: string;
    close: string;
    submit: string;
  };
  auth: {
    welcomeBack: string;
    signInSubtitle: string;
    email: string;
    password: string;
    createStudentAccount: string;
    alreadyHaveAccount: string;
    noAccountYet: string;
    verifyEmailTitle: string;
    verifyEmailHint: string;
    otpLabel: string;
    verifyButton: string;
    resendOtp: string;
    fullName: string;
    phone: string;
    confirmPassword: string;
    university: string;
    department: string;
    program: string;
    batch: string;
    studentId: string;
    idCardOptional: string;
  };
  home: {
    greetingMorning: string;
    greetingAfternoon: string;
    greetingEvening: string;
    upcomingDeadlines: string;
    urgentNotices: string;
    unreadMessages: string;
    todaysEvents: string;
    recentAnnouncements: string;
    quickGroups: string;
    viewAll: string;
    noDeadlines: string;
    noUrgentNotices: string;
    noEventsToday: string;
    noAnnouncements: string;
    noGroupsYet: string;
  };
  chats: {
    title: string;
    searchPlaceholder: string;
    noConversations: string;
    selectConversation: string;
    typeMessage: string;
    replyingTo: string;
    editingMessage: string;
    pinnedMessages: string;
    loadOlder: string;
    typingIndicator: string;
    announcementOnly: string;
    attachFile: string;
    online: string;
    offline: string;
    read: string;
  };
  groups: {
    title: string;
    myGroups: string;
    discoverGroups: string;
    joinGroup: string;
    requestJoin: string;
    joined: string;
    members: string;
    openChat: string;
    noGroupsFound: string;
  };
  notices: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    markRead: string;
    markComplete: string;
    completed: string;
    saveNotice: string;
    saved: string;
    acknowledge: string;
    acknowledged: string;
    attachments: string;
    sourceGroup: string;
    deadline: string;
    published: string;
    filters: {
      all: string;
      quiz: string;
      assignment: string;
      presentation: string;
      class_test: string;
      exam: string;
      lab_task: string;
      general: string;
      unread: string;
      upcoming: string;
      overdue: string;
      completed: string;
      saved: string;
    };
    countdown: {
      upcoming: string;
      due_soon: string;
      urgent: string;
      overdue: string;
      completed: string;
      cancelled: string;
    };
  };
  planner: {
    title: string;
    subtitle: string;
    monthly: string;
    weekly: string;
    daily: string;
    agenda: string;
    addPersonalEvent: string;
    conflictsDetected: string;
    overdueTasks: string;
    upcomingTasks: string;
    timezoneLabel: string;
    reminderSettings: string;
    noEventsInRange: string;
  };
  profile: {
    title: string;
    personalDetails: string;
    universityMemberships: string;
    verificationStatus: string;
    notificationSettings: string;
    privacyAndSessions: string;
    languageAndTheme: string;
    themeLight: string;
    themeDark: string;
    revokeOtherSessions: string;
    logoutAllDevices: string;
    activeSessions: string;
  };
}

export const MESSAGES: Record<Locale, TranslationDictionary> = {
  en: {
    appName: 'UniChat',
    tagline: 'Multi-University Academic & Communication Platform',
    nav: {
      home: 'Home',
      chats: 'Chats',
      groups: 'Groups',
      notices: 'Academic Notices',
      tasks: 'Assignments & Quizzes',
      routine: 'Routine',
      planner: 'Planner',
      profile: 'Profile',
    },
    common: {
      loading: 'Loading...',
      retry: 'Try again',
      save: 'Save',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      search: 'Search',
      send: 'Send',
      signOut: 'Sign out',
      signIn: 'Sign in',
      register: 'Register',
      noResults: 'No records found.',
      switchUniversity: 'Active University',
      all: 'All',
      close: 'Close',
      submit: 'Submit',
    },
    auth: {
      welcomeBack: 'Sign in to UniChat',
      signInSubtitle: 'Access your university groups, real-time chats, academic notices, and deadline planner.',
      email: 'University Email',
      password: 'Password',
      createStudentAccount: 'Create Student Account',
      alreadyHaveAccount: 'Already registered?',
      noAccountYet: 'New student on UniChat?',
      verifyEmailTitle: 'Verify Your University Email',
      verifyEmailHint: 'Enter the 6-digit OTP sent to your university email address.',
      otpLabel: '6-Digit Verification Code',
      verifyButton: 'Verify Email',
      resendOtp: 'Resend Code',
      fullName: 'Full Name',
      phone: 'Phone Number',
      confirmPassword: 'Confirm Password',
      university: 'University',
      department: 'Department',
      program: 'Academic Program',
      batch: 'Batch',
      studentId: 'Student ID',
      idCardOptional: 'University ID Card (optional, stored privately)',
    },
    home: {
      greetingMorning: 'Good morning',
      greetingAfternoon: 'Good afternoon',
      greetingEvening: 'Good evening',
      upcomingDeadlines: 'Upcoming Deadlines',
      urgentNotices: 'Urgent Notices',
      unreadMessages: 'Unread Messages',
      todaysEvents: "Today's Schedule",
      recentAnnouncements: 'Recent Announcements',
      quickGroups: 'Quick Group Access',
      viewAll: 'View all',
      noDeadlines: 'No upcoming deadlines right now.',
      noUrgentNotices: 'No urgent academic notices pending.',
      noEventsToday: 'No academic or personal events scheduled for today.',
      noAnnouncements: 'No recent university announcements.',
      noGroupsYet: 'You have not joined any academic groups yet.',
    },
    chats: {
      title: 'Messages',
      searchPlaceholder: 'Search conversations or messages...',
      noConversations: 'No conversations yet. Join an academic group or start a direct chat.',
      selectConversation: 'Select a conversation to view messages',
      typeMessage: 'Write a message...',
      replyingTo: 'Replying to',
      editingMessage: 'Editing message',
      pinnedMessages: 'Pinned',
      loadOlder: 'Load older messages',
      typingIndicator: 'is typing...',
      announcementOnly: 'Announcement-only mode — only moderators and teachers can post here.',
      attachFile: 'Attach file',
      online: 'Online',
      offline: 'Offline',
      read: 'Read',
    },
    groups: {
      title: 'Academic Groups',
      myGroups: 'My Groups',
      discoverGroups: 'Discover University Groups',
      joinGroup: 'Join Group',
      requestJoin: 'Request to Join',
      joined: 'Joined',
      members: 'members',
      openChat: 'Open Chat',
      noGroupsFound: 'No matching academic groups found.',
    },
    notices: {
      title: 'Smart Academic Notice Center',
      subtitle: 'All quizzes, assignments, presentations, exams, and course notices aggregated automatically from your joined groups.',
      searchPlaceholder: 'Search notices by title or description...',
      markRead: 'Mark Read',
      markComplete: 'Mark Complete',
      completed: 'Completed',
      saveNotice: 'Save',
      saved: 'Saved',
      acknowledge: 'Acknowledge',
      acknowledged: 'Acknowledged',
      attachments: 'Attachments',
      sourceGroup: 'Source Group',
      deadline: 'Deadline',
      published: 'Published',
      filters: {
        all: 'All',
        quiz: 'Quiz',
        assignment: 'Assignment',
        presentation: 'Presentation',
        class_test: 'Class Test',
        exam: 'Exam',
        lab_task: 'Lab Task',
        general: 'General',
        unread: 'Unread',
        upcoming: 'Upcoming',
        overdue: 'Overdue',
        completed: 'Completed',
        saved: 'Saved',
      },
      countdown: {
        upcoming: 'Upcoming',
        due_soon: 'Due Soon',
        urgent: 'Urgent',
        overdue: 'Overdue',
        completed: 'Completed',
        cancelled: 'Cancelled',
      },
    },
    planner: {
      title: 'Academic Planner & Calendar',
      subtitle: 'Auto-synced academic deadlines, schedules, personal reminders, and conflict detection.',
      monthly: 'Monthly',
      weekly: 'Weekly',
      daily: 'Daily',
      agenda: 'Agenda',
      addPersonalEvent: 'Add Personal Reminder',
      conflictsDetected: 'Schedule conflicts detected',
      overdueTasks: 'Overdue Tasks',
      upcomingTasks: 'Upcoming Tasks',
      timezoneLabel: 'Timezone',
      reminderSettings: 'Reminder Preferences',
      noEventsInRange: 'No events scheduled for this period.',
    },
    profile: {
      title: 'Student Profile & Preferences',
      personalDetails: 'Personal Details',
      universityMemberships: 'University Memberships',
      verificationStatus: 'Verification Status',
      notificationSettings: 'Notification Preferences',
      privacyAndSessions: 'Privacy & Active Sessions',
      languageAndTheme: 'Language & Appearance',
      themeLight: 'Light',
      themeDark: 'Dark',
      revokeOtherSessions: 'Revoke Other Sessions',
      logoutAllDevices: 'Sign Out All Devices',
      activeSessions: 'Active Sessions',
    },
  },
  bn: {
    appName: 'ইউনিচ্যাট',
    tagline: 'মাল্টি-ইউনিভার্সিটি একাডেমিক ও যোগাযোগ প্ল্যাটফর্ম',
    nav: {
      home: 'হোম',
      chats: 'চ্যাট',
      groups: 'গ্রুপ',
      notices: 'একাডেমিক নোটিশ',
      tasks: 'অ্যাসাইনমেন্ট ও কুইজ',
      routine: 'রুটিন',
      planner: 'প্ল্যানার',
      profile: 'প্রোফাইল',
    },
    common: {
      loading: 'লোড হচ্ছে...',
      retry: 'আবার চেষ্টা করুন',
      save: 'সংরক্ষণ করুন',
      cancel: 'বাতিল',
      delete: 'মুছুন',
      edit: 'সম্পাদনা',
      search: 'খুঁজুন',
      send: 'পাঠান',
      signOut: 'লগ আউট',
      signIn: 'লগ ইন',
      register: 'নিবন্ধন করুন',
      noResults: 'কোনো তথ্য পাওয়া যায়নি।',
      switchUniversity: 'সক্রিয় বিশ্ববিদ্যালয়',
      all: 'সব',
      close: 'বন্ধ করুন',
      submit: 'জমা দিন',
    },
    auth: {
      welcomeBack: 'ইউনিচ্যাটে লগ ইন করুন',
      signInSubtitle: 'আপনার বিশ্ববিদ্যালয়ের গ্রুপ, রিয়েল-টাইম চ্যাট, একাডেমিক নোটিশ এবং সময়সূচি অ্যাক্সেস করুন।',
      email: 'বিশ্ববিদ্যালয়ের ইমেইল',
      password: 'পাসওয়ার্ড',
      createStudentAccount: 'শিক্ষার্থী অ্যাকাউন্ট তৈরি করুন',
      alreadyHaveAccount: 'ইতিমধ্যেই অ্যাকাউন্ট আছে?',
      noAccountYet: 'ইউনিচ্যাটে নতুন শিক্ষার্থী?',
      verifyEmailTitle: 'বিশ্ববিদ্যালয়ের ইমেইল যাচাই করুন',
      verifyEmailHint: 'আপনার ইমেইলে পাঠানো ৬-সংখ্যার ওটিপি কোডটি লিখুন।',
      otpLabel: '৬-সংখ্যার যাচাইকরণ কোড',
      verifyButton: 'ইমেইল যাচাই করুন',
      resendOtp: 'পুনরায় কোড পাঠান',
      fullName: 'পূর্ণ নাম',
      phone: 'ফোন নম্বর',
      confirmPassword: 'পাসওয়ার্ড নিশ্চিত করুন',
      university: 'বিশ্ববিদ্যালয়',
      department: 'বিভাগ',
      program: 'একাডেমিক প্রোগ্রাম',
      batch: 'ব্যাচ',
      studentId: 'স্টুডেন্ট আইডি',
      idCardOptional: 'বিশ্ববিদ্যালয় আইডি কার্ড (ঐচ্ছিক, গোপনে সংরক্ষিত)',
    },
    home: {
      greetingMorning: 'শুভ সকাল',
      greetingAfternoon: 'শুভ অপরাহ্ণ',
      greetingEvening: 'শুভ সন্ধ্যা',
      upcomingDeadlines: 'আসন্ন ডেডলাইন',
      urgentNotices: 'জরুরি নোটিশ',
      unreadMessages: 'অপঠিত বার্তা',
      todaysEvents: 'আজকের সময়সূচি',
      recentAnnouncements: 'সাম্প্রতিক ঘোষণা',
      quickGroups: 'দ্রুত গ্রুপ অ্যাক্সেস',
      viewAll: 'সব দেখুন',
      noDeadlines: 'এই মুহূর্তে কোনো আসন্ন ডেডলাইন নেই।',
      noUrgentNotices: 'কোনো জরুরি একাডেমিক নোটিশ নেই।',
      noEventsToday: 'আজকের জন্য কোনো ইভেন্ট নির্ধারিত নেই।',
      noAnnouncements: 'সাম্প্রতিক কোনো বিশ্ববিদ্যালয়ের ঘোষণা নেই।',
      noGroupsYet: 'আপনি এখনো কোনো একাডেমিক গ্রুপে যুক্ত হননি।',
    },
    chats: {
      title: 'বার্তা',
      searchPlaceholder: 'কথোপকথন বা বার্তা খুঁজুন...',
      noConversations: 'এখনো কোনো কথোপকথন নেই।',
      selectConversation: 'বার্তা দেখতে একটি কথোপকথন নির্বাচন করুন',
      typeMessage: 'বার্তা লিখুন...',
      replyingTo: 'উত্তর দিচ্ছেন',
      editingMessage: 'বার্তা সম্পাদনা',
      pinnedMessages: 'পিন করা',
      loadOlder: 'পুরানো বার্তা লোড করুন',
      typingIndicator: 'লিখছেন...',
      announcementOnly: 'শুধুমাত্র ঘোষণার মোড — কেবল মডারেটর ও শিক্ষকরা পোস্ট করতে পারবেন।',
      attachFile: 'ফাইল যুক্ত করুন',
      online: 'অনলাইন',
      offline: 'অফলাইন',
      read: 'পঠিত',
    },
    groups: {
      title: 'একাডেমিক গ্রুপ',
      myGroups: 'আমার গ্রুপসমূহ',
      discoverGroups: 'বিশ্ববিদ্যালয়ের গ্রুপ খুঁজুন',
      joinGroup: 'গ্রুপে যোগ দিন',
      requestJoin: 'যোগদানের অনুরোধ',
      joined: 'যুক্ত আছেন',
      members: 'সদস্য',
      openChat: 'চ্যাট খুলুন',
      noGroupsFound: 'কোনো একাডেমিক গ্রুপ পাওয়া যায়নি।',
    },
    notices: {
      title: 'স্মার্ট একাডেমিক নোটিশ সেন্টার',
      subtitle: 'আপনার যুক্ত গ্রুপগুলো থেকে সকল কুইজ, অ্যাসাইনমেন্ট, প্রেজেন্টেশন এবং পরীক্ষার নোটিশ এক জায়গায়।',
      searchPlaceholder: 'শিরোনাম বা বিবরণ দিয়ে নোটিশ খুঁজুন...',
      markRead: 'পঠিত চিহ্নিত করুন',
      markComplete: 'সম্পন্ন চিহ্নিত করুন',
      completed: 'সম্পন্ন',
      saveNotice: 'সংরক্ষণ',
      saved: 'সংরক্ষিত',
      acknowledge: 'নিশ্চিত করুন',
      acknowledged: 'নিশ্চিতকৃত',
      attachments: 'সংযুক্তি',
      sourceGroup: 'উৎস গ্রুপ',
      deadline: 'শেষ সময়',
      published: 'প্রকাশিত',
      filters: {
        all: 'সব',
        quiz: 'কুইজ',
        assignment: 'অ্যাসাইনমেন্ট',
        presentation: 'প্রেজেন্টেশন',
        class_test: 'ক্লাস টেস্ট',
        exam: 'পরীক্ষা',
        lab_task: 'ল্যাব কাজ',
        general: 'সাধারণ',
        unread: 'অপঠিত',
        upcoming: 'আসন্ন',
        overdue: 'সময় অতিক্রান্ত',
        completed: 'সম্পন্ন',
        saved: 'সংরক্ষিত',
      },
      countdown: {
        upcoming: 'আসন্ন',
        due_soon: 'শীঘ্রই শেষ',
        urgent: 'জরুরি',
        overdue: 'সময় অতিক্রান্ত',
        completed: 'সম্পন্ন',
        cancelled: 'বাতিল',
      },
    },
    planner: {
      title: 'একাডেমিক প্ল্যানার ও ক্যালেন্ডার',
      subtitle: 'স্বয়ংক্রিয়ভাবে সিঙ্ক হওয়া একাডেমিক ডেডলাইন, রুটিন, ব্যক্তিগত রিমাইন্ডার এবং সময়সূচি সংঘাত শনাক্তকরণ।',
      monthly: 'মাসিক',
      weekly: 'সাপ্তাহিক',
      daily: 'দৈনিক',
      agenda: 'এজেন্ডা',
      addPersonalEvent: 'ব্যক্তিগত রিমাইন্ডার যোগ করুন',
      conflictsDetected: 'সময়সূচির সংঘাত শনাক্ত হয়েছে',
      overdueTasks: 'মেয়াদোত্তীর্ণ কাজ',
      upcomingTasks: 'আসন্ন কাজ',
      timezoneLabel: 'সময় অঞ্চল',
      reminderSettings: 'রিমাইন্ডার সেটিংস',
      noEventsInRange: 'এই সময়ের মধ্যে কোনো ইভেন্ট নেই।',
    },
    profile: {
      title: 'শিক্ষার্থী প্রোফাইল ও সেটিংস',
      personalDetails: 'ব্যক্তিগত তথ্য',
      universityMemberships: 'বিশ্ববিদ্যালয়ের সদস্যপদ',
      verificationStatus: 'যাচাইকরণের অবস্থা',
      notificationSettings: 'নোটিফিকেশন সেটিংস',
      privacyAndSessions: 'গোপনীয়তা ও সক্রিয় সেশন',
      languageAndTheme: 'ভাষা ও থিম',
      themeLight: 'লাইট',
      themeDark: 'ডার্ক',
      revokeOtherSessions: 'অন্যান্য সেশন বাতিল করুন',
      logoutAllDevices: 'সব ডিভাইস থেকে লগ আউট',
      activeSessions: 'সক্রিয় সেশনসমূহ',
    },
  },
};
