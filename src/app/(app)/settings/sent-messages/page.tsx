import { redirect } from 'next/navigation';

/** Moved to the sidebar (/sent-messages); kept for old bookmarks and links. */
export default function SentMessagesSettingsRedirect(): never {
  redirect('/sent-messages');
}
