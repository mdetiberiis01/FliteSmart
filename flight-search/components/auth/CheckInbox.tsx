import { Mail } from 'lucide-react';
import { ResendLink } from './ResendLink';

interface Props {
  email: string;
  next?: string;
  /** What happens once the email is confirmed. */
  children: React.ReactNode;
}

/** Shown after signing up, until the person opens the link in their email. */
export function CheckInbox({ email, next, children }: Props) {
  return (
    <div className="panel p-6 md:p-8 text-center">
      <div className="w-14 h-14 rounded-full bg-brand/10 flex items-center justify-center mx-auto mb-5">
        <Mail className="w-7 h-7 text-brand" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="text-xl font-bold text-slate-900 mb-2">Check your inbox</h2>
      <p className="text-[15px] text-slate-600">
        We sent a confirmation link to <span className="font-medium text-slate-700 break-words">{email}</span>.
      </p>
      <p className="mt-1 mb-6 text-[15px] text-slate-600">{children}</p>
      <div className="max-w-xs mx-auto">
        <p className="mb-2 text-sm text-slate-600">Nothing after a few minutes? Check your spam folder, or:</p>
        <ResendLink email={email} next={next} />
      </div>
    </div>
  );
}
