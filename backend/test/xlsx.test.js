'use strict';
/** Bộ đọc/ghi .xlsx tự viết (common/xlsx.js): đúng dữ liệu + không bị treo với XML dị dạng. Không cần DB. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { zipSync, strToU8 } = require('fflate');
const { buildXlsx, readFirstSheet } = require('../src/common/xlsx');

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/** Dựng file .xlsx tối thiểu với sheet XML và sharedStrings tuỳ ý (mô phỏng file Excel thật hoặc file độc). */
function craft(sheetXml, sharedXml) {
  const files = {
    'xl/workbook.xml': `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${NS}"><sheetData>${sheetXml}</sheetData></worksheet>`,
  };
  if (sharedXml != null) files['xl/sharedStrings.xml'] = `<sst xmlns="${NS}">${sharedXml}</sst>`;
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
}

test('ghi rồi đọc lại đúng dữ liệu (chuỗi inline, tiếng Việt, ký tự đặc biệt)', () => {
  const rows = [['Email', 'Tên hiển thị'], ['a@b.vn', 'Nguyễn Văn Á <&> "x"']];
  const out = readFirstSheet(buildXlsx([{ name: 'S', rows }]));
  assert.deepEqual(out.map((r) => [...r]), rows);
  assert.deepEqual(out.map((r) => r.rowNumber), [1, 2]);
});

test('đọc shared strings, bỏ phiên âm <rPh>, giữ vị trí cột khi có ô trống, dòng tự đóng', () => {
  const shared = '<si><t>Xin chào</t></si><si><r><t>Đậm</t></r><r><t xml:space="preserve"> thường</t></r><rPh sb="0" eb="1"><t>PHIENAM</t></rPh></si>';
  const sheet = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"/><row r="3"><c r="B3"><v>42</v></c><c r="D3" t="str"><v>a&amp;b</v></c></row>';
  const out = readFirstSheet(craft(sheet, shared));
  assert.deepEqual([...out[0]], ['Xin chào', '', 'Đậm thường']);
  assert.deepEqual([...out[1]], []);
  assert.deepEqual([...out[2]], ['', '42', '', 'a&b']);
  assert.deepEqual(out.map((r) => r.rowNumber), [1, 2, 3]);
});

test('thẻ <c> không nhầm với <cols>/<col>; dừng ở maxRows', () => {
  const sheet = Array.from({ length: 10 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}" t="inlineStr"><is><t>r${i}</t></is></c></row>`).join('');
  const out = readFirstSheet(craft(sheet), { maxRows: 3 });
  assert.equal(out.length, 3);
  assert.equal(out[2][0], 'r2');
});

/** Mỗi ca: file .xlsx vài KB, XML thiếu thẻ đóng. Phải báo 400 (file lỗi cấu trúc) và xong nhanh, không treo tiến trình. */
const HOSTILE = {
  'nhiều <row> không đóng': ['<row r="1">'.repeat(80_000), null],
  'nhiều <c> không đóng trong 1 dòng': [`<row r="1">${'<c r="A1">'.repeat(80_000)}</row>`, null],
  'nhiều <v> không đóng trong 1 ô': [`<row r="1"><c r="A1">${'<v>'.repeat(80_000)}</c></row>`, null],
  'nhiều <si> không đóng': ['<row r="1"><c r="A1" t="s"><v>0</v></c></row>', '<si>'.repeat(80_000)],
  'nhiều <t>/<rPh> không đóng': ['<row r="1"><c r="A1" t="s"><v>0</v></c></row>', `<si>${'<rPh><t>'.repeat(40_000)}</si>`],
};
for (const [name, [sheet, shared]] of Object.entries(HOSTILE)) {
  test(`[BUG B01] XML dị dạng không làm treo bộ đọc: ${name}`, () => {
    const buf = craft(sheet, shared);
    const t = Date.now();
    assert.throws(() => readFirstSheet(buf), (e) => e.status === 400, 'XML thiếu thẻ đóng phải báo 400, không được đọc ra dữ liệu');
    const ms = Date.now() - t;
    assert.ok(ms < 1500, `mất ${ms}ms cho file ${buf.length} byte`);
  });
}
