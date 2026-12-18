import type { ClientEmailKind, SendChannel } from '@/features/case-activity/types';

/** One outgoing client message (email or WhatsApp) for the office-wide list. */
export type SentMessage = {
  id: string;
  caseId: string;
  /** "<client name>" or "#<case number>" — never null for a live case. */
  clientLabel: string;
  kind: ClientEmailKind;
  channel: SendChannel;
  recipient: string | null;
  subject: string;
  body: string;
  senderId: string | null;
  senderName: string | null;
  createdAt: string;
};

export type SentMessagesData = {
  messages: SentMessage[];
  /** Owner sees everyone's messages; everyone else only their own. */
  scope: 'all' | 'own';
  /** True when the list was cut at MAX_SENT_MESSAGES (oldest dropped). */
  truncated: boolean;
};

export type SentMessagesFilter = {
  q: string;
  channel: SendChannel | null;
  sender: string | null;
  from: string | null;
  to: string | null;
};
