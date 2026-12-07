export const TEMPLATE_TOKEN_RE = /\{\{\s*([a-z_]+)\s*\}\}/g;

export function escapeTemplateHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function templateFillClass(key) {
  return `template-fill template-fill-${key}`;
}

export function findTemplateToken(value, key) {
  const match = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`).exec(String(value ?? ''));
  if (!match) return null;
  return { start: match.index, end: match.index + match[0].length, token: match[0] };
}

// Filled example text. Each known placeholder is a colored mark.
// `definitions` is an optional map of key -> plain-language meaning, shown on hover.
export function appendFilledTemplate(parent, template, values, definitions = {}) {
  const source = String(template ?? '');
  let last = 0;
  TEMPLATE_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = TEMPLATE_TOKEN_RE.exec(source))) {
    if (match.index > last) parent.append(source.slice(last, match.index));
    const key = match[1];
    const token = `{{${key}}}`;
    const known = Object.prototype.hasOwnProperty.call(values, key);
    if (!known) {
      parent.append(match[0]);
      last = match.index + match[0].length;
      continue;
    }
    const text = String(values[key] ?? '');
    const detail = String(definitions?.[key] || '').trim();
    const mark = document.createElement('mark');
    mark.className = templateFillClass(key);
    mark.dataset.key = key;
    mark.dataset.token = token;
    mark.title = detail ? `${token} — ${detail}` : token;
    const spoken = detail ? `${detail} (${token})` : token;
    mark.setAttribute('aria-label', text ? `${spoken}: ${text}` : `${spoken} (empty)`);
    mark.textContent = text;
    parent.append(mark);
    last = match.index + match[0].length;
  }
  if (last < source.length) parent.append(source.slice(last));
}

export function templateSourceHighlightHtml(template) {
  const source = String(template ?? '');
  let html = '';
  let last = 0;
  TEMPLATE_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = TEMPLATE_TOKEN_RE.exec(source))) {
    if (match.index > last) html += escapeTemplateHtml(source.slice(last, match.index));
    const key = match[1];
    const token = match[0];
    html += `<mark class="${templateFillClass(key)}" data-key="${escapeTemplateHtml(
      key
    )}" data-token="{{${escapeTemplateHtml(key)}}}">${escapeTemplateHtml(token)}</mark>`;
    last = match.index + match[0].length;
  }
  if (last < source.length) html += escapeTemplateHtml(source.slice(last));
  return html;
}

export function paintTemplateFieldBackdrop(control) {
  const backdrop = control?.parentElement?.querySelector('.template-field-backdrop');
  if (!backdrop) return;
  backdrop.innerHTML = templateSourceHighlightHtml(control.value);
  backdrop.scrollTop = control.scrollTop;
  backdrop.scrollLeft = control.scrollLeft;
}

export function wireTemplateHighlightField(control) {
  if (!control || control.dataset.templateHighlight === 'yes') return control;
  const shell = document.createElement('div');
  shell.className = `template-field-shell ${
    control.tagName === 'TEXTAREA' ? 'is-multiline' : 'is-single'
  }`;
  const backdrop = document.createElement('pre');
  backdrop.className = 'template-field-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  control.parentNode?.insertBefore(shell, control);
  shell.append(backdrop, control);
  control.dataset.templateHighlight = 'yes';
  const sync = () => paintTemplateFieldBackdrop(control);
  control.addEventListener('input', sync);
  control.addEventListener('scroll', () => {
    backdrop.scrollTop = control.scrollTop;
    backdrop.scrollLeft = control.scrollLeft;
  });
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(sync).observe(control);
  }
  sync();
  return control;
}
