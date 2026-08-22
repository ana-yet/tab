/**
 * Favicon and domain icon generator
 */

export function getFaviconUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const domain = parsed.hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
  } catch (e) {
    return null;
  }
}

export function getDomainLabel(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    return parsed.hostname.replace(/^www\./, '');
  } catch (e) {
    return targetUrl;
  }
}

export function getFallbackEmoji(title) {
  const t = (title || '').toLowerCase();
  if (t.includes('github')) return '◉';
  if (t.includes('mail') || t.includes('gmail')) return '✉';
  if (t.includes('drive')) return '◆';
  if (t.includes('chat') || t.includes('gpt')) return '✦';
  if (t.includes('claude') || t.includes('ai')) return '🤖';
  if (t.includes('react')) return '⚛';
  if (t.includes('next')) return 'N';
  if (t.includes('node')) return '⬡';
  if (t.includes('mongo')) return '◆';
  if (t.includes('youtube')) return '▶';
  if (t.includes('reddit')) return '💬';
  if (t.includes('twitter') || t.includes('x.com')) return '𝕏';
  return '🔗';
}
