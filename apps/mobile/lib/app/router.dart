import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:unichat_mobile/core/localization/app_localizations.dart';
import 'package:unichat_mobile/features/auth/presentation/auth_controller.dart';
import 'package:unichat_mobile/features/auth/presentation/login_screen.dart';
import 'package:unichat_mobile/features/auth/presentation/register_screen.dart';
import 'package:unichat_mobile/features/chats/presentation/chat_detail_screen.dart';
import 'package:unichat_mobile/features/chats/presentation/chats_list_screen.dart';
import 'package:unichat_mobile/features/groups/presentation/groups_screen.dart';
import 'package:unichat_mobile/features/home/presentation/home_screen.dart';
import 'package:unichat_mobile/features/notices/presentation/notices_screen.dart';
import 'package:unichat_mobile/features/notifications/presentation/notifications_screen.dart';
import 'package:unichat_mobile/features/planner/presentation/planner_screen.dart';
import 'package:unichat_mobile/features/profile/presentation/profile_screen.dart';
import 'package:unichat_mobile/features/settings/presentation/settings_screen.dart';
import 'package:unichat_mobile/features/universities/presentation/university_selection_screen.dart';
import 'package:unichat_mobile/features/verification/presentation/otp_verification_screen.dart';
import 'package:unichat_mobile/features/verification/presentation/verification_status_screen.dart';

final Provider<GoRouter> appRouterProvider = Provider<GoRouter>((Ref ref) {
  final AuthState authState = ref.watch(authControllerProvider);

  return GoRouter(
    initialLocation: '/home',
    redirect: (BuildContext context, GoRouterState state) {
      if (authState.isInitializing) return null;

      final bool loggedIn = authState.isAuthenticated;
      final String loc = state.matchedLocation;
      final bool isPublicRoute =
          loc == '/login' || loc == '/register' || loc == '/verify-otp';

      if (!loggedIn && !isPublicRoute) {
        return '/login';
      }
      if (loggedIn && isPublicRoute) {
        return '/home';
      }
      return null;
    },
    routes: <RouteBase>[
      GoRoute(
        path: '/login',
        builder: (BuildContext _, GoRouterState __) => const LoginScreen(),
      ),
      GoRoute(
        path: '/register',
        builder: (BuildContext _, GoRouterState __) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/verify-otp',
        builder: (BuildContext _, GoRouterState state) => OtpVerificationScreen(
          email: state.uri.queryParameters['email'] ?? '',
        ),
      ),
      StatefulShellRoute.indexedStack(
        builder: (
          BuildContext context,
          GoRouterState state,
          StatefulNavigationShell shell,
        ) {
          final AppLocalizations l10n = AppLocalizations.of(context);
          return Scaffold(
            body: shell,
            bottomNavigationBar: NavigationBar(
              selectedIndex: shell.currentIndex,
              onDestinationSelected: (int index) => shell.goBranch(
                index,
                initialLocation: index == shell.currentIndex,
              ),
              destinations: <NavigationDestination>[
                NavigationDestination(
                  icon: const Icon(Icons.home_outlined),
                  selectedIcon: const Icon(Icons.home),
                  label: l10n.home,
                ),
                NavigationDestination(
                  icon: const Icon(Icons.chat_bubble_outline),
                  selectedIcon: const Icon(Icons.chat_bubble),
                  label: l10n.chats,
                ),
                NavigationDestination(
                  icon: const Icon(Icons.groups_outlined),
                  selectedIcon: const Icon(Icons.groups),
                  label: l10n.groups,
                ),
                NavigationDestination(
                  icon: const Icon(Icons.campaign_outlined),
                  selectedIcon: const Icon(Icons.campaign),
                  label: l10n.notices,
                ),
                NavigationDestination(
                  icon: const Icon(Icons.calendar_month_outlined),
                  selectedIcon: const Icon(Icons.calendar_month),
                  label: l10n.planner,
                ),
                NavigationDestination(
                  icon: const Icon(Icons.person_outline),
                  selectedIcon: const Icon(Icons.person),
                  label: l10n.profile,
                ),
              ],
            ),
          );
        },
        branches: <StatefulShellBranch>[
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: '/home',
                builder: (BuildContext _, GoRouterState __) =>
                    const HomeScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: '/chats',
                builder: (BuildContext _, GoRouterState __) =>
                    const ChatsListScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: '/groups',
                builder: (BuildContext _, GoRouterState __) =>
                    const GroupsScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: '/notices',
                builder: (BuildContext _, GoRouterState state) => NoticesScreen(
                  highlightNoticeId: state.uri.queryParameters['highlight'],
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: '/planner',
                builder: (BuildContext _, GoRouterState __) =>
                    const PlannerScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: <RouteBase>[
              GoRoute(
                path: '/profile',
                builder: (BuildContext _, GoRouterState __) =>
                    const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
      // Deep-linkable top-level routes (supports unichat:// and https://app.unichat.edu/*)
      GoRoute(
        path: '/chats/:conversationId',
        builder: (BuildContext _, GoRouterState state) => ChatDetailScreen(
          conversationId: state.pathParameters['conversationId'] ?? '',
          title: state.uri.queryParameters['title'],
          isReadOnly: state.uri.queryParameters['readOnly'] == 'true',
        ),
      ),
      GoRoute(
        path: '/universities',
        builder: (BuildContext _, GoRouterState __) =>
            const UniversitySelectionScreen(),
      ),
      GoRoute(
        path: '/verification',
        builder: (BuildContext _, GoRouterState __) =>
            const VerificationStatusScreen(),
      ),
      GoRoute(
        path: '/notifications',
        builder: (BuildContext _, GoRouterState __) =>
            const NotificationsScreen(),
      ),
      GoRoute(
        path: '/settings',
        builder: (BuildContext _, GoRouterState __) => const SettingsScreen(),
      ),
    ],
  );
});
