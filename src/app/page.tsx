import { redirect } from 'next/navigation';

export default function HomePage() {
  // Redirect to the users page to create the first user
  redirect('/users');
}
