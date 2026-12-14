"""Chuẩn hoá file Excel danh sách Gấu Vàng (mỗi năm 1 định dạng) thành JSON seed.
Dùng: python scripts/normalize_laureates.py <file.xlsx> <out.json>
Không xuất mã nhân viên và cờ "đã nghỉ việc" (dữ liệu nhân sự, không cần cho website công khai)."""
import json, re, sys, unicodedata
import openpyxl

CANON = ["Huy chương sáng tạo", "Ấn kiếm Ngọc", "Ấn kiếm vàng", "Bút nghiên vàng", "Tinh kỳ vàng",
         "Thanh kiếm vàng", "Mũi tên vàng", "Chiến binh vàng", "Sản phẩm vàng", "Cây kèn vàng", "Bàn tay vàng"]

def norm(s):
    s = unicodedata.normalize("NFC", str(s)).strip().lower()
    return re.sub(r"\s+", " ", s)

CANON_KEYS = {norm(c): c for c in CANON}

def match_award(text):
    t = norm(text)
    t = re.sub(r"^(khen thưởng|giải)\s+", "", t)
    t = re.sub(r"\s*\d{4}$", "", t).strip()
    if t in CANON_KEYS:
        return CANON_KEYS[t]
    for k, v in CANON_KEYS.items():
        if k in t:
            return v
    return None

HEAD = {
    "name": ["họ tên nhân viên", "họ và tên đề cử", "họ và tên", "họ tên", "cán bộ, nhân viên", "người đạt giải"],
    "award": ["tên giải đề cử", "tên giải thưởng", "tên giải", "giải thưởng"],
    "title": ["chức vụ - phòng ban", "chức danh", "vị trí công việc", "vị trí"],
    "unit": ["văn phòng/trung tâm", "đơn vị công tác", "văn phòng/tt"],
    "dept": ["phòng ban"],
}

def find_header(ws):
    for idx, row in enumerate(ws.iter_rows(min_row=1, max_row=8, max_col=12, values_only=True), start=1):
        cells = [norm(c) if c is not None else "" for c in row]
        cols = {}
        for key, labels in HEAD.items():
            for i, c in enumerate(cells):
                if c in labels and i not in cols.values():
                    cols.setdefault(key, i)
        if "name" in cols:
            return idx, cols
    return None, None

def clean_name(s):
    s = re.sub(r"^(ông|bà|anh|chị)\s+", "", str(s).strip(), flags=re.I)
    s = re.sub(r"\s+", " ", s).strip()
    return re.sub(r"(?<=[a-zà-ỹ])x$", "", s)  # lỗi gõ thừa "x" cuối tên (vd "Vânx")

def clean(s):
    if s is None:
        return ""
    s = re.sub(r"\s+", " ", str(s)).strip()
    s = re.sub(r"\s*-\s*-\s*", " - ", s)
    return s.strip(" -")

def main(src, out):
    wb = openpyxl.load_workbook(src, data_only=True)
    result, unknown = [], set()
    for ws in wb.worksheets:
        if not re.fullmatch(r"\d{4}", ws.title.strip()):
            continue
        year = int(ws.title.strip())
        hrow, cols = find_header(ws)
        if not hrow:
            print("!! no header", year); continue
        current_award, order = None, 0
        for row in ws.iter_rows(min_row=hrow + 1, max_col=12, values_only=True):
            vals = [v for v in row if v not in (None, "")]
            if not vals:
                continue
            name = row[cols["name"]] if cols["name"] < len(row) else None
            if not name or (isinstance(name, str) and match_award(name) and len(vals) == 1):
                # dòng tiêu đề nhóm: tên giải hoặc khối
                text = str(vals[0]) if not isinstance(vals[0], (int, float)) else (str(vals[1]) if len(vals) > 1 else "")
                a = match_award(text)
                if a:
                    current_award = a
                continue
            if isinstance(name, (int, float)):
                continue
            award = current_award  # ô tên giải thường bị merge: kế thừa giá trị dòng trên
            if "award" in cols and row[cols["award"]]:
                award = match_award(row[cols["award"]]) or clean(row[cols["award"]])
                if award not in CANON:
                    unknown.add(award)
                current_award = award
            if not award:
                unknown.add(f"(no award) {year} {name}"); continue
            title = clean(row[cols["title"]]) if "title" in cols else ""
            unit_parts = [clean(row[cols[k]]) for k in ("dept", "unit") if k in cols and row[cols[k]]]
            order += 1
            result.append({"year": year, "award": award, "fullName": clean_name(name),
                           "position": title, "unit": " - ".join(p for p in unit_parts if p), "sortOrder": order})
    json.dump({"awards": CANON, "laureates": result}, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    from collections import Counter
    print("total", len(result)); print(sorted(Counter(r["year"] for r in result).items()))
    print("by award", Counter(r["award"] for r in result).most_common())
    print("unknown", unknown)

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
