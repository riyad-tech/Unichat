'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useAdminAuth } from '@/providers/AdminAuthProvider';
import { Button, Card } from '@/components/ui/Primitives';

export default function AdminIndexRouterPage() {
  const router = useRouter();
  const {
    isLoading,
    token,
    canAccessSuperAdmin,
    canAccessUniversityAdmin,
    canAccessTeacher,
    signOut,
  } = useAdminAuth();

  useEffect(() => {
    if (isLoading) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    if (canAccessSuperAdmin) {
      router.replace('/super-admin');
    } else if (canAccessUniversityAdmin) {
      router.replace('/university-admin');
    } else if (canAccessTeacher) {
      router.replace('/teacher');
    }
  }, [isLoading, token, canAccessSuperAdmin, canAccessUniversityAdmin, canAccessTeacher, router]);

  if (isLoading || !token || canAccessSuperAdmin || canAccessUniversityAdmin || canAccessTeacher) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)]">
        <p className="text-sm text-[var(--uc-text-secondary)]">Loading authorized workspace...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--uc-bg)] p-4">
      <Card className="w-full max-w-md p-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold">Student Account Detected</h1>
        <p className="mt-2 text-xs text-[var(--uc-text-secondary)]">
          This portal is restricted to Super Administrators, University Administrators, Department
          Administrators, and Teachers. Students should use the UniChat Student Web App.
        </p>
        <Button
          variant="danger"
          className="mt-5"
          onClick={async () => {
            await signOut();
            router.replace('/login');
          }}
        >
          Sign Out
        </Button>
      </Card>
    </div>
  );
}
