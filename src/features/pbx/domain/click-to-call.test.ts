import { describe, expect, it } from 'vitest';

import { buildClickToCallUrl, parseClickToCallLink } from './click-to-call';

const SECRET = 'ab12cd34ef56ab12cd34ef56ab12cd34-1234567890-987654321';
const LINK = `https://app.telclick.co.il/click2call.php?exten=${SECRET}&auto_answer=yes&phone=0501234567`;

describe('click-to-call', () => {
  it('takes the extension secret out of a ClickCall link', () => {
    expect(parseClickToCallLink(`  ${LINK} `)).toBe(SECRET);
  });

  it('refuses other hosts, paths and malformed keys', () => {
    expect(parseClickToCallLink(LINK.replace('app.telclick.co.il', 'evil.example'))).toBeNull();
    expect(parseClickToCallLink(LINK.replace('click2call.php', 'other.php'))).toBeNull();
    expect(parseClickToCallLink(LINK.replace(SECRET, 'x'))).toBeNull();
    expect(parseClickToCallLink('not a link')).toBeNull();
  });

  it('builds the dial request with a normalized number and auto-answer', () => {
    const url = new URL(buildClickToCallUrl(SECRET, '+972-50-123-4567') ?? '');
    expect(url.origin + url.pathname).toBe('https://app.telclick.co.il/click2call.php');
    expect(url.searchParams.get('phone')).toBe('0501234567');
    expect(url.searchParams.get('auto_answer')).toBe('yes');
    expect(url.searchParams.get('exten')).toBe(SECRET);
  });

  it('refuses a number that is not a valid Israeli phone', () => {
    expect(buildClickToCallUrl(SECRET, '123')).toBeNull();
  });
});
