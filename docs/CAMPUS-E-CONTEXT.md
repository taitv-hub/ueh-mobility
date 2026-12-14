# Cơ sở E — bối cảnh phố minh họa

Ở chặng đi bộ tại E, chọn 3D và Toàn cảnh. Bản dựng chứa 16 tim đường đã cắt và 46 dấu nền lân cận. Trục Nguyễn Văn Thủ ở phía mặt tiền/sân hiện có; không đổi mô hình, cổng, tọa độ trạm, logic chỉ đường hay chặng vận hành. Phép đặt bối cảnh vào hệ trục mô hình là gần đúng và không dùng để dẫn đường ngoài thực địa.

- **Đường:** © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Bản trích [vùng quanh E](https://api.openstreetmap.org/api/0.6/map?bbox=106.69755,10.78885,106.70038,10.79110). Bề rộng vỉa hè/đường và sơn đường dùng số ước lượng, không thể hiện hạ tầng đã khảo sát.
- **Dấu nền nhà:** 4 từ OSM và 42 từ [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), tile Vietnam/132230111, đợt 2026-11-12. [Điều khoản CDLA Permissive 2.0](../assets/models/CAMPUS-E-MICROSOFT-DATA-LICENSE.txt). Chiều cao chưa xác minh; vật liệu, ô cửa, màu mái và mảng sân là diễn họa.
- **Cây:** cùng hình tán, thân và ba tông xanh từ mô hình Campus A Masterplan M01 đã có trong dự án. Vị trí và cỡ cây bên E là minh họa.
- **Ảnh tham khảo:** [UEH Technology Convergence Hub, cơ sở E](https://ueh.edu.vn/college/ctd-office/vi/%5Bueh-50%5D-le-ra-mat-ueh-technology-convergence-hub-diem-hoi-tu-cong-nghe-ket-noi-tri-thuc-va-doi-moi-sang-tao-vi-su-phat-trien-ben-vung-79202), chỉ xem làm tham chiếu. Không có ảnh Google Maps/Street View hoặc ảnh bài viết được đưa vào mô hình.

Tạo lại bản trích cần Python và Shapely 2, tải XML OSM và tile Microsoft riêng:

```bash
python tools/build-e-context.py --osm /your/path/ueh-e-osm.xml \
  --microsoft /your/path/ms-vn-tile.gz --output assets/models/campus-e-neighborhood.json
python tools/extract-campus-a-tree.py
```

Viewer chỉ tải hai tệp JSON nhỏ khi mở cảnh E, không gọi dịch vụ bản đồ để dựng nền tại runtime. Tắt/bật 2D–3D không đổi vé hoặc lượt thuê. Nếu chỉ bối cảnh lỗi, khối trường và dải đường dự phòng vẫn hiện; nếu không tải được khối trường, ứng dụng trở về 2D.

**Khối E trong chế độ toàn cảnh.** Tám nhóm tầng từ tệp GLB được đặt theo mặt sàn chính, không theo điểm thấp nhất của nhóm. Tầng 1 có phần vế thang thò xuống 1,498 m dưới mặt sàn và là tầng sai lệch rõ nhất nếu lấy mốc cũ. Mặt dưới sàn tầng kế tiếp đỡ sát mốc trên của tầng dưới; các dải nền kính lùi vào theo biên sàn che khe hở render. Tắt lớp nối khi cắt tầng để không che mặt bằng và đường đi. Đây là hình học hiển thị, không phải số đo hiện trạng.
