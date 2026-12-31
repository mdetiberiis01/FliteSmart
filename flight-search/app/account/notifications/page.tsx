'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getUser } from '@/lib/supabase/auth';
import { AccountShell } from '@/components/account/AccountShell';

export default function NotificationsPage() {
  const router = useRouter();

  useEffect(() => {
    getUser().then((u) => { if (!u) router.push('/login'); });
  }, [router]);

  return (
    <AccountShell title="Notifications">
      <div className="panel px-6 py-10 text-center">
        <h2 className="font-semibold text-slate-900 mb-1">Notifications</h2>
        <p className="text-[15px] text-slate-600">Notification preferences are coming soon.</p>
      </div>
    </AccountShell>
  );
}
