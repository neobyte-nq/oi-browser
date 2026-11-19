// v0.10 · Ce scrie in meniul de la click dreapta, dupa locul unde ai dat click.
// Intoarce o lista de { act, text } (sau { sep: true }); actiunile le face main.js.
'use strict';

module.exports = function construiesteMeniu(params, t, poateInapoi, poateInainte) {
  const m = [];
  const sep = () => { if (m.length && !m[m.length - 1].sep) m.push({ sep: true }); };
  const link = /^https?:\/\//.test(params.linkURL || '') ? params.linkURL : '';
  const img = params.mediaType === 'image' && /^(https?|data):/.test(params.srcURL || '') ? params.srcURL : '';
  const sel = String(params.selectionText || '').trim();
  const ef = params.editFlags || {};

  if (link) {
    m.push({ act: 'link-tab', text: t.m_open_tab });
    m.push({ act: 'link-copy', text: t.m_copy_link });
  }
  if (img) {
    sep();
    m.push({ act: 'img-save', text: t.m_save_image });
    m.push({ act: 'img-copy', text: t.m_copy_image });
    if (/^https?:/.test(img)) m.push({ act: 'img-tab', text: t.m_open_image });
  }
  if (params.isEditable) {
    sep();
    m.push({ act: 'cut', text: t.m_cut, off: !ef.canCut });
    m.push({ act: 'copy', text: t.m_copy, off: !ef.canCopy });
    m.push({ act: 'paste', text: t.m_paste, off: !ef.canPaste });
    m.push({ act: 'select-all', text: t.m_select_all });
  } else if (sel) {
    sep();
    m.push({ act: 'copy', text: t.m_copy });
    const scurt = sel.length > 24 ? sel.slice(0, 24) + '…' : sel;
    m.push({ act: 'search', text: String(t.m_search || '{s}').replace('{s}', scurt) });
  }
  if (!link && !img && !params.isEditable && !sel) {
    m.push({ act: 'back', text: t.m_back, off: !poateInapoi });
    m.push({ act: 'forward', text: t.m_forward, off: !poateInainte });
    m.push({ act: 'reload', text: t.m_reload });
    sep();
    m.push({ act: 'save-page', text: t.m_save_page });
    m.push({ act: 'print', text: t.m_print });
  }
  if (m.length && m[m.length - 1].sep) m.pop();
  return m;
};
