# 01. Tổng quan

**Website Gấu Vàng 2026** — trang tin tức nội bộ cho giải thưởng thường niên Gấu Vàng của MISA, mùa thứ 21, với banner chính là sự kiện *Lễ trao giải Gấu Vàng 2026*.

## Hai phần độc lập
- **BE / CMS** (`backend/`): API + trang quản trị `/admin`. Biên tập viên tạo chuyên mục, viết bài, đính kèm file, nhập ảnh từ Google Drive, quản lý danh sách người đạt giải, thư viện ảnh, cấu hình trang.
- **FE** (`frontend/`): trang tin tức công khai (Next.js). Link riêng, gọi BE qua API công khai chỉ-đọc.

## Nội dung (theo tài liệu mô tả website trên Drive)
- Sự kiện 2026, Tin tức, Câu chuyện Gấu vàng (dạng story), Văn nghệ Gấu vàng (dạng video).
- Về giải thưởng: giới thiệu + 11 hạng mục giải theo đúng thứ tự trong tài liệu.
- Danh sách Gấu vàng qua các năm: 720 lượt vinh danh, 13 năm (2012–2014, 2016–2025; file gốc không có sheet 2011 và 2015).
- Thư viện ảnh, Liên hệ ban tổ chức.

## Người dùng
- Khán giả: nhân viên MISA (đọc, không đăng nhập).
- Quản trị: vai trò `admin` (toàn quyền, kể cả cấu hình và tài khoản) và `editor` (nội dung).

## Nguồn dữ liệu
- Key visual, logo: `_source/` (không commit). Logo lấy nguyên bản từ `D:\Logo`, chỉ thu nhỏ theo tỉ lệ, không vẽ lại.
- Danh sách giải: `_source/danh-sach-gau-vang.xlsx` → `scripts/normalize_laureates.py` → `backend/seed/laureates.json`.
