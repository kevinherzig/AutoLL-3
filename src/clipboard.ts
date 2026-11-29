/**
 * Copy text from a tap inside the bookmarklet on Disney's page.
 *
 * `navigator.clipboard.writeText` is asked first, from the tap, so iOS can
 * tie it to the gesture. When that is missing or rejected, a hidden textarea
 * and `execCommand('copy')` are the path Safari still accepts.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // The park page often rejects the async clipboard. The selection copy
    // below still runs in this same turn when the rejection is immediate.
  }
  return copyWithTextarea(text);
}

function copyWithTextarea(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.readOnly = true;
  area.setAttribute('aria-hidden', 'true');
  area.tabIndex = -1;
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.left = '0';
  area.style.width = '1px';
  area.style.height = '1px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.focus();
  area.select();
  try {
    area.setSelectionRange(0, text.length);
  } catch {
    // A field that cannot take a range still has select().
  }
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  area.remove();
  return copied;
}
