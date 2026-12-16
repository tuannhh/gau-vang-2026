'use strict';
/**
 * Đọc / ghi file Excel .xlsx tối giản (chỉ chữ, không công thức) — đủ cho file mẫu và import danh sách.
 * Không dùng exceljs/xlsx vì kéo theo các gói có lỗ hổng (unzipper: Zip Slip; xlsx: prototype pollution).
 * Chỉ dựa vào fflate (giải nén/nén zip, không phụ thuộc gói khác) — không bao giờ ghi file ra đĩa.
 */
const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate');
const { badRequest } = require('./errors');

const MAX_PART_BYTES = 20 * 1024 * 1024; // giới hạn sau giải nén mỗi phần — chặn "zip bomb"
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Escape chữ cho XML, bỏ ký tự điều khiển không hợp lệ trong XML 1.0 */
const esc = (s) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unesc = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') {
    const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  }
  return ENTITIES[e.toLowerCase()] ?? m;
});

/** 0 → A, 25 → Z, 26 → AA */
function colName(i) {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
/** "AB12" → 27 */
function colIndex(ref) {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() || 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/* ---------------- Ghi ---------------- */

// Kiểu ô: 0 thường · 1 tiêu đề (đậm, chữ trắng nền xanh) · 2 chữ, định dạng Text (giữ số 0 đầu) · 3 xuống dòng · 4 đậm
const STYLE = { normal: 0, head: 1, text: 2, wrap: 3, bold: 4 };
const STYLES_XML = `${XML_HEAD}<styleSheet xmlns="${NS_MAIN}">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF12295F"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC9CFDC"/></left><right style="thin"><color rgb="FFC9CFDC"/></right><top style="thin"><color rgb="FFC9CFDC"/></top><bottom style="thin"><color rgb="FFC9CFDC"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="49" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/**
 * Dựng 1 sheet. cell = chuỗi | { v, style }. columns = [{ width, style }].
 * validations = [{ sqref: 'C2:C500', list: ['A', 'B'] }] → ô chọn từ danh sách.
 */
function sheetXml({ rows = [], columns = [], freezeHeader = false, validations = [] }) {
  const cols = columns.length
    ? `<cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width || 14}" customWidth="1"${c.style ? ` style="${STYLE[c.style]}"` : ''}/>`).join('')}</cols>`
    : '';
  const data = rows.map((row, r) => `<row r="${r + 1}">${row.map((cell, c) => {
    const { v, style } = cell !== null && typeof cell === 'object' ? cell : { v: cell };
    if (v == null || v === '') return '';
    const s = style ? ` s="${STYLE[style]}"` : '';
    return `<c r="${colName(c)}${r + 1}" t="inlineStr"${s}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const views = freezeHeader
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';
  const dv = validations.length
    ? `<dataValidations count="${validations.length}">${validations.map((v) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Giá trị không hợp lệ" error="Chọn một giá trị trong danh sách" sqref="${v.sqref}"><formula1>"${esc(v.list.join(','))}"</formula1></dataValidation>`).join('')}</dataValidations>`
    : '';
  return `${XML_HEAD}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">${views}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${data}</sheetData>${dv}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;
}

/** sheets = [{ name, rows, columns, freezeHeader, validations }] → Buffer .xlsx */
function buildXlsx(sheets) {
  const n = sheets.length;
  const files = {
    '[Content_Types].xml': `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML_HEAD}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES_XML,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s); });
  const zipped = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 });
  return Buffer.from(zipped);
}

/* ---------------- Đọc ---------------- */

const malformed = () => badRequest('File Excel bị lỗi cấu trúc (hãy mở bằng Excel rồi lưu lại dạng .xlsx)');

/**
 * Duyệt lần lượt các phần tử <tag ...>...</tag> hoặc <tag .../> trong xml — quét TUYẾN TÍNH bằng indexOf.
 * Không dùng regex lười ([\s\S]*?): với XML thiếu thẻ đóng, regex quét lại tới cuối chuỗi ở mỗi vị trí
 * (bậc 2) → file vài KB chặn tiến trình nhiều giây. Thiếu thẻ đóng → 400. Không hỗ trợ thẻ cùng tên lồng nhau
 * (row, c, v, si, t, rPh trong .xlsx không lồng nhau).
 */
function* elements(xml, tag) {
  const open = `<${tag}`;
  const close = `</${tag}>`;
  let pos = 0;
  for (;;) {
    const i = xml.indexOf(open, pos);
    if (i < 0) return;
    const ch = xml[i + open.length];
    // Ranh giới tên thẻ: "<c" không được khớp "<cols", "<col"
    if (ch !== '>' && ch !== '/' && ch !== ' ' && ch !== '\t' && ch !== '\n' && ch !== '\r') { pos = i + open.length; continue; }
    const gt = xml.indexOf('>', i);
    if (gt < 0) throw malformed();
    if (xml[gt - 1] === '/') {
      yield { attrs: xml.slice(i + open.length, gt - 1), inner: '' };
      pos = gt + 1;
      continue;
    }
    const end = xml.indexOf(close, gt + 1);
    if (end < 0) throw malformed();
    yield { attrs: xml.slice(i + open.length, gt), inner: xml.slice(gt + 1, end) };
    pos = end + close.length;
  }
}

/** Ghép mọi <t> trong 1 khối chuỗi (bỏ phần phiên âm <rPh>) */
function textOf(xml) {
  let clean = '';
  let pos = 0;
  for (;;) {
    const i = xml.indexOf('<rPh', pos);
    if (i < 0) { clean += xml.slice(pos); break; }
    const end = xml.indexOf('</rPh>', i);
    if (end < 0) throw malformed();
    clean += xml.slice(pos, i);
    pos = end + 6;
  }
  let out = '';
  for (const { inner } of elements(clean, 't')) out += unesc(inner);
  return out;
}
const attr = (attrs, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1];

/**
 * Đọc sheet đầu tiên của file .xlsx → mảng các dòng, mỗi dòng là mảng chuỗi (ô trống = '').
 * Mỗi dòng kèm số dòng trong Excel: rows[i].rowNumber. Dừng sau maxRows dòng.
 */
function readFirstSheet(buf, { maxRows = 1000 } = {}) {
  let files;
  try {
    let total = 0;
    files = unzipSync(new Uint8Array(buf), {
      filter: (f) => {
        const want = f.name === 'xl/workbook.xml' || f.name === 'xl/_rels/workbook.xml.rels' || f.name === 'xl/sharedStrings.xml'
          || /^xl\/worksheets\/[^/]+\.xml$/.test(f.name);
        if (!want) return false;
        total += f.originalSize;
        if (f.originalSize > MAX_PART_BYTES || total > MAX_TOTAL_BYTES) throw badRequest('Nội dung file Excel quá lớn');
        return true;
      },
    });
  } catch (e) {
    if (e.status) throw e;
    throw badRequest('File không phải Excel .xlsx hợp lệ (hãy dùng file mẫu, lưu dạng .xlsx)');
  }
  const read = (name) => (files[name] ? strFromU8(files[name]) : null);
  const workbook = read('xl/workbook.xml');
  if (!workbook) throw badRequest('File không phải Excel .xlsx hợp lệ (hãy dùng file mẫu, lưu dạng .xlsx)');

  // Sheet đầu tiên theo thứ tự trong workbook → đường dẫn qua file quan hệ
  const firstSheet = /<sheet\b([^>]*)\/?>/.exec(workbook)?.[1] || '';
  const rid = /\br:id="([^"]+)"/.exec(firstSheet)?.[1];
  const rels = read('xl/_rels/workbook.xml.rels') || '';
  let target = null;
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    if (attr(m[1], 'Id') === rid) target = attr(m[1], 'Target');
  }
  const path = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target}`).replace(/\/\.\//g, '/') : 'xl/worksheets/sheet1.xml';
  const sheet = read(path);
  if (!sheet) throw badRequest('Không đọc được sheet đầu tiên trong file Excel');

  const sharedXml = read('xl/sharedStrings.xml');
  const shared = [];
  if (sharedXml) for (const { inner } of elements(sharedXml, 'si')) shared.push(textOf(inner));

  const rows = [];
  let nextRow = 1;
  for (const rm of elements(sheet, 'row')) {
    const rowNumber = Number(attr(rm.attrs, 'r')) || nextRow;
    nextRow = rowNumber + 1;
    const cells = [];
    let nextCol = 0;
    for (const cm of elements(rm.inner, 'c')) {
      const ref = attr(cm.attrs, 'r');
      const col = ref ? colIndex(ref) : nextCol;
      nextCol = col + 1;
      if (col > 50) continue; // bỏ cột quá xa — file nhập chỉ cần vài cột
      const t = attr(cm.attrs, 't');
      const inner = cm.inner;
      let v = '';
      if (t === 'inlineStr') v = textOf(inner);
      else {
        const raw = elements(inner, 'v').next().value?.inner;
        if (raw != null) v = t === 's' ? (shared[Number(raw)] ?? '') : unesc(raw);
      }
      cells[col] = v;
    }
    const row = Array.from({ length: cells.length }, (_, i) => cells[i] ?? '');
    row.rowNumber = rowNumber;
    rows.push(row);
    if (rows.length >= maxRows) break;
  }
  return rows;
}

module.exports = { buildXlsx, readFirstSheet, colName, colIndex };
