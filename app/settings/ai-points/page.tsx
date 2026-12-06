import { redirect } from 'next/navigation';

export default function AiPointsRedirectPage() {
  redirect('/settings?tab=billing');
}
