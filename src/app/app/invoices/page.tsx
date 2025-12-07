import { redirect } from 'next/navigation';

export default function InvoicesPage() {
  redirect('/app/invoices/new-invoice');
}
