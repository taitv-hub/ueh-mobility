# Nguồn dữ liệu & Ghi công (UEH Mobility)

- **Ảnh và nhận diện**: Ảnh chụp mặt tiền/cổng chính Cơ sở A tại 59C Nguyễn Đình Chiểu lấy từ tư liệu thực tế trong bộ bàn giao Campus A do chủ dự án cung cấp, chuyển sang JPEG để dùng trên web. Logo UEH tham khảo [hệ thống nhận diện UEH](https://www.ueh.edu.vn/he-thong-nhan-dien-ueh/). Mobility là dự án minh họa độc lập của sinh viên.
- **Địa chỉ cơ sở và trạm UEH FLEX**:
  - Cơ sở A: 59C Nguyễn Đình Chiểu / 17 Phạm Ngọc Thạch; Trạm FLEX A: Đối diện 138B Nguyễn Đình Chiểu.
  - Cơ sở V: Trạm FLEX V tại 115 Trần Quốc Thảo.
  - Cơ sở E: 54 Nguyễn Văn Thủ; Trạm FLEX E: 06 Phan Kế Bính.
  - Nguồn tham chiếu: Công bố thử nghiệm UEH FLEX và thông báo địa chỉ các cơ sở UEH.
- **Dữ liệu mặt bằng & mô hình 3D Cơ sở A + Bối cảnh Hồ Con Rùa**:
  - Mặt bằng công năng 5 tầng (`202511 BV CS A.pdf` / `01_Tang_tret.png` .. `05_Mai.png`), mô hình kiến trúc `Campus_A_Kien_Truc_V3` (`campus_geometry.json`, tỉ lệ 1:1 mét) và bối cảnh `Masterplan_M01` (`site_coordinates.json`, `Masterplan_Hien_Trang_M01.glb`).
  - Asset Hồ Con Rùa gốc trên 3D Warehouse do **Trần Văn Hưng** cung cấp, đã hiệu chỉnh khớp viền mặt nước bản đồ trong bộ bàn giao M01.
- **Dữ liệu phòng & quy tắc thang Cơ sở E**:
  - Danh mục phòng, tọa độ cửa/hành lang và quy tắc thang máy (dừng tầng `0, 4, 5, 6`; tầng `7` chỉ đi `CT1`) tham chiếu dữ liệu wayfinding dự án cá nhân `taitv-hub/Tech-Convergence-Hub`.
- **Bản đồ đường phố & lớp Vector cục bộ**:
  - Dữ liệu đường phố, công viên, mặt nước và hình học tuyến © **OpenStreetMap contributors**, giấy phép **ODbL 1.0** (https://www.openstreetmap.org/copyright).
- **Thư viện mã nguồn mở**:
  - Leaflet, Three.js (r128), jsQR, qrcode-generator — giấy phép lưu tại thư mục `vendor/`.

- Logo UEH University trong đoạn mở đầu: [UEH](https://www.ueh.edu.vn/images/ueh-logo.jpg) · [Hệ thống nhận diện UEH](https://www.ueh.edu.vn/he-thong-nhan-dien-ueh/), ảnh gốc lưu cục bộ cho bản mô phỏng độc lập.
