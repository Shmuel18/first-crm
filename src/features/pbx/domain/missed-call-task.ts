/**
 * Text of the call-back task opened for a missed number (mig 264). Task
 * titles are office DATA (stored, shown as-is to the assignee), written in
 * the office's language — like the checklist presets — not i18n keys.
 */
export function missedCallTaskTitle(who: string, count: number): string {
  return count > 1
    ? `לחזור ל${who} — התקשר/ה ${count} פעמים ולא נענה`
    : `לחזור ל${who} — שיחה שלא נענתה`;
}

/** Who to name in the task: the matched client, else the number itself. */
export function missedCallWho(phone: string, clientName: string | null): string {
  return clientName?.trim() ? `${clientName.trim()} (${phone})` : phone;
}

/** tasks.metadata marker linking a task to the number it is about. */
export const PBX_TASK_PHONE_KEY = 'pbx_phone';
