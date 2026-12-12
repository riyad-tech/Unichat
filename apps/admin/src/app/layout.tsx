import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminAuthProvider } from '@/providers/AdminAuthProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'UniChat Administration & Faculty Console',
  description:
    'Role-gated Super Admin, University Admin, and Teacher dashboards with strict multi-university isolation.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <AdminAuthProvider>{children}</AdminAuthProvider>
      </body>
    </html>
  );
}
