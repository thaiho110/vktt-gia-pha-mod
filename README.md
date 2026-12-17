# Gia Phả — mod cho Vạn Kiếp Tu Tiên

Mỗi kiếp không còn là một người xa lạ. Gia Phả ghi lại đời từng kiếp, cho kiếp sau được sinh vào dòng họ của
kiếp trước và mang theo một món gia bảo.

## Có gì

- **📜 Gia Phả:** xem lại đời của từng kiếp đã kết thúc — tóm tắt, mốc đời theo tuổi (hoặc toàn bộ nhật ký),
  người quen (quan hệ, cách họ gọi mình, hảo cảm qua năm tháng, có biết mình từ kiếp trước không), gia bảo nhận và
  để lại, đời trước và đời sau trong họ — cùng cây gia tộc. Kiếp đang chơi được giữ kín: chỉ mở sau khi kiếp kết
  thúc.
- **👶 Sinh vào gia tộc:** đầu kiếp mới, nếu dòng họ mà kiếp trước để lại có mặt trong thế giới này, bảng này tự
  mở và hỏi có muốn sinh vào họ đó không. Đồng ý thì nhân vật mang họ đó, quê ở nhà họ (đổi chỗ bắt đầu, không tốn
  thời gian). Từ chối thì không có gì thay đổi. Chỉ chọn được trước khi thời gian trôi.
- **🏺 Gia bảo:** chọn một món đồ của game trong túi làm gia bảo.

## Luật gia bảo

- Chỉ một món, chỉ đồ của game (không nhận đồ do mod khác thêm vào), phẩm cấp nào cũng được.
- Lúc mất, món đồ phải còn trong túi, và kiếp này phải thuộc một dòng họ.
- Chỉ kiếp **ngay sau**, và chỉ khi **sinh vào cùng họ**, mới nhận được — một cái. Từ chối sinh vào họ, sinh vào
  họ khác, hay để qua thêm một kiếp: gia bảo mất.

## Không làm gì

- Không truyền tu vi, chỉ số, linh thạch, công pháp hay đan phương sang kiếp sau. Đây không phải bản hack.
- Không ghi vào dữ liệu lưu của game; dữ liệu của mod nằm riêng trong trình duyệt (IndexedDB `gia_pha`).
- Chỉ ghi được những kiếp chơi khi đã bật mod. Dòng họ có từ trước khi cài mod vẫn được mời sinh vào, nhưng ghi là
  "tổ tiên không rõ".
- Chạy cùng được với Trainer và Hỗ Trợ Tân Thủ, không đụng đến mod khác. Nếu bảng chọn linh căn của Trainer đang mở
  lúc vào kiếp mới, đóng nó trước rồi chọn sinh vào gia tộc.

## Sao lưu

Bảng 📜 Gia Phả → **Xuất** → **Tải JSON** (các kiếp đã kết thúc và cây gia tộc), hoặc **Chép văn bản** để đọc như
một câu chuyện. Xóa dữ liệu trình duyệt sẽ xóa luôn gia phả.

**Cài đặt:** tải `gia_pha.zip` ở [Releases](https://github.com/thaiho110/vktt-gia-pha-mod/releases) → trong game mở **Cấu hình → Mods** → cài tệp zip → bật mod.
Hoặc **Cài từ link** với `https://raw.githubusercontent.com/thaiho110/vktt-gia-pha-mod/dist/gia_pha.zip`: nút **Kiểm bản mới** của game sẽ tìm bản mới.
Bản cài từ tệp cũng tự gắn link này khi mod chạy (nút hiện sau lần tải lại trang kế tiếp).

## English

Gia Phả (family saga) for Vạn Kiếp Tu Tiên.

- **📜 Gia Phả** — each ended life's chronicle (summary, milestones by age or the full log, the people who mattered
  and how they addressed you, heirlooms received and left, who came before and after) and the family tree. The life
  being played stays sealed until it ends.
- **👶 Sinh vào gia tộc** — at the very start of a new life, if a clan a past life left exists in this world, the
  panel opens and offers to be born into it: the family surname and its home as your start. Declining changes
  nothing. Only before any time passes.
- **🏺 Gia bảo** — mark one game item. The very next life, if born into the same family, receives one unit. Mod
  items can't be marked; there is no grade cap. If the item left the bag before death, or the next life is not born
  into the family, it is lost.

Not a cheat: no cultivation, stats, money, techniques or recipes carry over. It never writes the game's save (its
data lives in the browser's IndexedDB `gia_pha`), only records lives played with the mod, and works alongside the
Trainer and Hỗ Trợ Tân Thủ. Back up from **📜 Gia Phả → Xuất → Tải JSON**.

Install: download `gia_pha.zip` from [Releases](https://github.com/thaiho110/vktt-gia-pha-mod/releases) → **Settings → Mods** in the game → install the zip → enable the mod.
Or install from link with `https://raw.githubusercontent.com/thaiho110/vktt-gia-pha-mod/dist/gia_pha.zip`: the game's own update check then finds new versions.
A copy installed from the zip gets this link by itself when the mod runs (the button shows after the next page reload).

Development: `npm install`, `npm test` (static check, unit tests with coverage minimums, smoke test), `npm run build`.
See `CLAUDE.md`.
