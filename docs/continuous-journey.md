# Thiết kế hành trình liên tục

Bản demo có một nút bắt đầu, một phòng đích, một thanh tiến độ và một hướng dẫn hiện hành. View chuyển từ 3D trong nhà sang bản đồ đường phố rồi trở lại sơ đồ tầng. Người dùng có thể tạm dừng, tua từng bước, chạy lại hoặc đổi phương tiện. Tự chuyển các bước nhận xe và trả xe chỉ là mô phỏng; phần thử thao tác riêng vẫn cần xác nhận vé/QR/bãi.

## Đối chiếu thiết kế

- [Citymapper GO](https://citymapper.com/news/597/go-your-personal-trip-assistant): một lần bắt đầu, hướng dẫn việc cần làm ở bước hiện tại.
- [Citymapper scooter](https://content.citymapper.com/news/2268/turn-by-turn-directions-for-scooters): tính cả đoạn ra xe, chạy xe và đỗ xe.
- [LA Metro Micro](https://www.metro.net/riding/micro/micro-guide/): phân biệt trạm đón, khung giờ đón và xe được chỉ định.
- [Lime](https://help.li.me/hc/en-au/articles/115004745967-Ending-your-ride): kết thúc lượt thuê khi trả xe đúng vị trí.
- [Esri Indoors](https://doc.esri.com/en/arcgis-pro/latest/help/data/indoors/create-the-indoors-network.html): nối mạng đường đi trong nhà bằng lối đi ngoài trời.
- [UEH Wayfinding](https://nhaphoc.ueh.edu.vn/dinh-huong-sau-nhap-hoc/hanh-trang-hoc-tap/dai-hoc-thong-minh/ueh-wayfinding/): tham khảo hiện trạng tra cứu phòng và mô hình cơ sở của UEH.

Ứng dụng thử nghiệm này không phải dịch vụ của các đơn vị trên và không điều phối xe thật.
