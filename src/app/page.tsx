import { redirect } from 'next/navigation';

export default function RootPage() {
  // In Phase 1 MVP, redirect directly to active Saudi Arabia market
  redirect('/sa');
}
