import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

class AppLocalizations {
  const AppLocalizations(this.locale);

  final Locale locale;

  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('bn'),
  ];

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  static AppLocalizations of(BuildContext context) {
    final AppLocalizations? result =
        Localizations.of<AppLocalizations>(context, AppLocalizations);
    assert(result != null, 'No AppLocalizations found in context');
    return result!;
  }

  bool get isBangla => locale.languageCode == 'bn';

  String get appName => isBangla ? 'ইউনিচ্যাট' : 'UniChat';
  String get home => isBangla ? 'হোম' : 'Home';
  String get chats => isBangla ? 'চ্যাট' : 'Chats';
  String get groups => isBangla ? 'গ্রুপ' : 'Groups';
  String get notices => isBangla ? 'নোটিশ' : 'Notices';
  String get planner => isBangla ? 'প্ল্যানার' : 'Planner';
  String get notifications => isBangla ? 'নোটিফিকেশন' : 'Notifications';
  String get profile => isBangla ? 'প্রোফাইল' : 'Profile';
  String get settings => isBangla ? 'সেটিংস' : 'Settings';

  String get signIn => isBangla ? 'লগ ইন' : 'Sign In';
  String get signOut => isBangla ? 'লগ আউট' : 'Sign Out';
  String get register => isBangla ? 'নিবন্ধন করুন' : 'Create Student Account';
  String get verifyEmail => isBangla ? 'ইমেইল যাচাই করুন' : 'Verify University Email';
  String get resendOtp => isBangla ? 'পুনরায় কোড পাঠান' : 'Resend Code';
  String get email => isBangla ? 'বিশ্ববিদ্যালয়ের ইমেইল' : 'University Email';
  String get password => isBangla ? 'পাসওয়ার্ড' : 'Password';
  String get fullName => isBangla ? 'পূর্ণ নাম' : 'Full Name';
  String get phone => isBangla ? 'ফোন নম্বর' : 'Phone Number';
  String get studentId => isBangla ? 'স্টুডেন্ট আইডি' : 'Student ID';
  String get batch => isBangla ? 'ব্যাচ' : 'Batch';
  String get selectUniversity => isBangla ? 'বিশ্ববিদ্যালয় নির্বাচন করুন' : 'Select University';
  String get retry => isBangla ? 'আবার চেষ্টা করুন' : 'Retry';
  String get save => isBangla ? 'সংরক্ষণ করুন' : 'Save';
  String get cancel => isBangla ? 'বাতিল' : 'Cancel';
  String get search => isBangla ? 'খুঁজুন' : 'Search';
  String get offlineBanner => isBangla
      ? 'আপনি বর্তমানে অফলাইনে আছেন। সংযোগ ফিরে এলে ডেটা সিঙ্ক হবে।'
      : 'You are offline. Changes will sync when connectivity returns.';

  String get upcomingDeadlines => isBangla ? 'আসন্ন ডেডলাইন' : 'Upcoming Deadlines';
  String get urgentNotices => isBangla ? 'জরুরি নোটিশ' : 'Urgent Notices';
  String get todaysEvents => isBangla ? 'আজকের সময়সূচি' : "Today's Schedule";
  String get quickGroups => isBangla ? 'দ্রুত গ্রুপ অ্যাক্সেস' : 'Quick Groups';
  String get unreadMessages => isBangla ? 'অপঠিত বার্তা' : 'Unread Messages';
  String get loadOlder => isBangla ? 'পুরানো বার্তা লোড করুন' : 'Load older messages';
  String get writeMessage => isBangla ? 'বার্তা লিখুন...' : 'Write a message...';
  String get markAllRead => isBangla ? 'সব পঠিত চিহ্নিত করুন' : 'Mark all read';
  String get addPersonalReminder =>
      isBangla ? 'ব্যক্তিগত রিমাইন্ডার যোগ করুন' : 'Add Personal Reminder';
  String get themeMode => isBangla ? 'থিম মোড' : 'Appearance Theme';
  String get language => isBangla ? 'ভাষা' : 'Language';
  String get dataSaver =>
      isBangla ? 'মোবাইল ডেটা সেভার মোড' : 'Mobile Data Saver (optimize images)';

  String countdownLabel(String status) {
    return switch (status) {
      'upcoming' => isBangla ? 'আসন্ন' : 'Upcoming',
      'due_soon' => isBangla ? 'শীঘ্রই শেষ' : 'Due Soon',
      'urgent' => isBangla ? 'জরুরি' : 'Urgent',
      'overdue' => isBangla ? 'সময় অতিক্রান্ত' : 'Overdue',
      'completed' => isBangla ? 'সম্পন্ন' : 'Completed',
      'cancelled' => isBangla ? 'বাতিল' : 'Cancelled',
      _ => status,
    };
  }
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) =>
      locale.languageCode == 'en' || locale.languageCode == 'bn';

  @override
  Future<AppLocalizations> load(Locale locale) =>
      SynchronousFuture<AppLocalizations>(AppLocalizations(locale));

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}
