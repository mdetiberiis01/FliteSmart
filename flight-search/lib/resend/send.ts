import { Resend } from 'resend';

/** Sends one email. Throws if it was not accepted: Resend reports that in its reply instead. */
export async function sendEmail(email: Parameters<Resend['emails']['send']>[0]): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY is not set');
  const { error } = await new Resend(apiKey).emails.send(email);
  if (error) throw new Error(`Email was not sent: ${error.message}`);
}
