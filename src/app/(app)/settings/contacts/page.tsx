import { redirect } from 'next/navigation';

/** Contacts moved out of Settings to their own screen (2026-12-22). */
export default function ContactsSettingsPage(): never {
  redirect('/contacts');
}
