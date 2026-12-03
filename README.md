# MIVA

MIVA là một hệ thống thương mại điện tử (E-commerce) đa nền tảng hoàn chỉnh, nơi người bán có thể tạo gian hàng để bán sản phẩm, khách hàng có thể mua sắm, và ban quản trị có thể giám sát toàn bộ hoạt động.

Hệ thống phục vụ 4 nhóm người dùng chính trên 4 cổng ứng dụng độc lập:
- **Khách hàng (Customer)**: Truy cập trang mua sắm để tìm kiếm, xem chi tiết, thu thập voucher, đặt hàng nhiều gian hàng và theo dõi vận đơn.
- **Chủ cửa hàng (Vendor)**: Quản lý gian hàng, sản phẩm/biến thể, khuyến mãi, khảo sát khách hàng và đóng gói xuất kho.
- **Nhân viên vận hành (Employee)**: Điều phối xác nhận đơn hàng, xử lý yêu cầu hủy/hoàn tiền, giám sát sự cố và giao nhận nội bộ (Bưu tá MIVA Express).
- **Quản trị viên (Admin)**: Vận hành toàn sàn, phê duyệt đối tác Vendor, quản lý nhân sự & phân ca, danh mục, khuyến mãi toàn sàn và báo cáo doanh thu/thuế sàn.

Để phục vụ 4 nhóm người dùng này, dự án được tổ chức thành các thành phần phối hợp chặt chẽ:
- **Frontend**: Trang web mua sắm dành cho Khách hàng (`frontend/`).
- **Admin**: Cổng quản trị toàn sàn dành cho Quản trị viên (`admin/`).
- **Vendor**: Cổng quản lý gian hàng dành cho Đối tác bán hàng (`vendor/`).
- **Employee**: Cổng điều phối đơn hàng & giao nhận dành cho Nhân viên (`employee/`).
- **Shared**: Thư viện UI components, hooks, API client và tiện ích dùng chung giữa 4 cổng giao diện (`shared/`).
- **Desktop**: Ứng dụng máy tính (Electron) đóng gói cổng mua sắm (`desktop/`).
- **Backend**: Máy chủ API trung tâm (NestJS + Prisma + Socket.IO Realtime) xử lý toàn bộ nghiệp vụ (`backend/`).
- **Database (Cơ sở dữ liệu)**: PostgreSQL gồm 27 bảng nghiệp vụ chuẩn hóa chặt chẽ.
- **Dataset**: Bộ công cụ sinh dữ liệu mẫu thực tế (`seed.sql`, `validate.sql`) đồng bộ theo đúng 27 bảng (`dataset/`).

---

## Mục lục

1. [Hiểu kiến trúc MIVA trong 5 phút](#hiểu-kiến-trúc-miva-trong-5-phút)
2. [Sơ đồ tổng thể](#sơ-đồ-tổng-thể)
3. [Cây thư mục tổng quát](#cây-thư-mục-tổng-quát)
4. [Cấu trúc thư mục gốc](#cấu-trúc-thư-mục-gốc)
5. [Backend](#backend)
6. [NestJS cho người chưa biết](#nestjs-cho-người-chưa-biết)
7. [Giải thích Backend theo Module](#giải-thích-backend-theo-module)

---

## Hiểu kiến trúc MIVA trong 5 phút

Để dễ hình dung, hãy tưởng tượng MIVA là một **Nhà hàng**:

- **Frontend / Admin / Vendor (Giao diện hiển thị)**: Chính là **Quầy lễ tân & Bàn ăn**. Khách hàng chỉ nhìn thấy quyển menu đẹp mắt và bấm chọn món. Quầy lễ tân không tự nấu ăn, nó chỉ nhận yêu cầu.
- **Backend**: Chính là **Nhà bếp (Đội ngũ đầu bếp)**. Nơi đây ẩn phía sau, không ai nhìn thấy. Khi nhận được yêu cầu "Cho 1 đĩa cơm", đầu bếp sẽ tính toán công thức, kiểm tra xem còn gạo không, rồi mới nấu và bê ra.
- **Database (PostgreSQL)**: Là **Nhà kho nguyên liệu và Sổ kế toán**. Nơi lưu trữ gạo, thịt, và cuốn sổ ghi chép doanh thu.
- **API (Application Programming Interface)**: Là **Nhân viên bồi bàn**. Bồi bàn (API) là "cầu nối" chạy từ Quầy lễ tân (Frontend) mang tờ order xuống Nhà bếp (Backend), rồi lại bưng món ăn (Dữ liệu) từ Bếp lên cho Khách (Frontend).
- **Prisma**: Trong nhà bếp có rất nhiều đầu bếp (Backend) nói tiếng Việt, nhưng ông thủ kho (Database) lại chỉ hiểu tiếng Anh. **Prisma** là **Người phiên dịch** giúp Backend dễ dàng nói chuyện, lấy và cất dữ liệu vào Database mà không cần nói tiếng Anh (SQL).
- **Dataset**: Là **Đồ ăn nhựa trưng bày**. Khi nhà hàng mới xây xong chưa có đồ ăn thật, ta dùng đồ giả để bày lên bàn xem nhà hàng trông có đẹp không.

---

## Sơ đồ tổng thể

```mermaid
flowchart LR
    Customer(Khách hàng) -->|Mở web| Frontend(Frontend Web)
    AdminUser(Admin) -->|Mở web| AdminApp(Admin Web)
    VendorUser(Người bán) -->|Mở web| VendorApp(Vendor Web)
    EmpUser(Nhân viên / Bưu tá) -->|Mở web| EmpApp(Employee Web)
    Customer -->|Cài phần mềm| Desktop(Desktop App)

    Desktop -.Bao bọc.-> Frontend

    Frontend -->|REST + Socket.IO| Backend(Máy chủ Backend)
    AdminApp -->|REST + Socket.IO| Backend
    VendorApp -->|REST + Socket.IO| Backend
    EmpApp -->|REST + Socket.IO| Backend

    Backend -->|Prisma ORM| Database[(PostgreSQL - 27 Bảng)]
```

**Giải thích mũi tên:**
1. Khách hàng/Admin/Người bán tương tác trực tiếp bằng cách nhấp chuột trên trang web (`Frontend`, `Admin`, `Vendor`).
2. Bất kỳ lúc nào người dùng nhấp chuột (ví dụ: Đăng nhập), trang web sẽ "Gọi API" (giao việc cho bồi bàn) để gửi tài khoản/mật khẩu xuống `Backend`.
3. `Backend` nhận được, sẽ nhờ `Prisma` lục tìm trong `Database PostgreSQL` xem tài khoản đó có đúng không.
4. Kết quả đi ngược từ `Database` -> `Backend` -> `Frontend` để hiện thông báo "Đăng nhập thành công" cho người dùng.

---

## Cây thư mục tổng quát

Dưới đây là cây thư mục thực tế của dự án MIVA tại gốc thư mục:

```text
htttdn/
├── admin/                      # Cổng quản trị dành cho Admin
├── backend/                    # Máy chủ Backend / API & Realtime trung tâm (NestJS)
├── dataset/                    # Bộ công cụ sinh dữ liệu mẫu chuẩn 27 bảng
├── desktop/                    # Ứng dụng máy tính Electron (bao bọc Frontend)
├── employee/                   # Cổng điều phối đơn hàng & bưu tá cho Nhân viên
├── frontend/                   # Website mua sắm cho Khách hàng
├── shared/                     # Components, hooks và utils dùng chung cho 4 cổng web
├── vendor/                     # Cổng quản lý gian hàng cho Đối tác bán hàng
│
├── README.md                   # Tài liệu tổng quan kiến trúc hệ thống
├── README_AUTH_ACCOUNT.md      # Tài liệu cơ chế xác thực & phân tách tài khoản 4 vai trò
├── SURVEY_CRM_DOCS.md          # Tài liệu phân hệ Khảo sát khách hàng (Survey CRM)
├── HUONG_DAN_AUTOMATION_TEST.md# Hướng dẫn chạy kiểm thử tự động
└── MANUAL_TEST_PLAN.md         # Kịch bản kiểm thử nghiệp vụ toàn diện
```

> **Lưu ý về `node_modules/`:** Trong bất kỳ thư mục nào ở trên, bạn cũng có thể thấy một thư mục tên là `node_modules/`. Đây là thư mục chứa "các công cụ tải từ trên mạng về" do người khác viết sẵn để hệ thống sử dụng (giống như hòm đồ nghề). Lập trình viên **không bao giờ** vào thư mục này để sửa code. Khi dự án lỗi thiếu thư viện, chỉ cần chạy lệnh `npm install` là máy tính sẽ tự động lên mạng tải lại hòm đồ nghề này.

---

## Cấu trúc thư mục gốc

Dưới đây là chức năng thực tế của từng thành phần nằm ở ngoài cùng (root):

| Thành phần | Loại | Chức năng |
|---|---|---|
| `admin/` | Application | Cổng quản trị toàn sàn (React, Vite, Tailwind). Quản lý đối tác Vendor, đơn hàng & vận đơn, danh mục, voucher sàn, nhân sự & phân ca, khảo sát và phân tích doanh thu. |
| `frontend/` | Application | Website mua sắm chính cho khách hàng (React, Vite). Hỗ trợ tìm kiếm, biến thể màu/size, giỏ hàng, ví voucher, tách đơn nhiều shop, hoàn tiền và đánh giá. |
| `vendor/` | Application | Cổng dành cho chủ gian hàng (React, Vite). Quản lý sản phẩm, đóng gói xuất kho, in phiếu bàn giao bưu tá, mã giảm giá shop, khảo sát và thống kê doanh thu. |
| `employee/` | Application | Cổng nội bộ cho nhân viên vận hành & bưu tá MIVA Express (React, Vite). Điều phối đơn hàng, duyệt yêu cầu hủy/hoàn tiền, xử lý sự cố và cập nhật hành trình giao hàng. |
| `shared/` | Shared Library | Chứa API client, Socket.IO realtime client, UI primitives và hàm định dạng/gom nhóm đơn dùng chung cho cả 4 cổng giao diện. |
| `desktop/` | Application | Dùng Electron đóng gói `frontend` thành ứng dụng máy tính độc lập. |
| `backend/` | Application | Máy chủ trung tâm viết bằng **NestJS + Prisma + Socket.IO** phục vụ đồng thời cả 4 cổng ứng dụng. |
| `dataset/` | Data Script | Bộ generator TypeScript sinh tự động `output/seed.sql` và `output/validate.sql` khớp chính xác với 27 bảng PostgreSQL. |
| `SURVEY_CRM_DOCS.md`| Documentation | Tài liệu kỹ thuật chuyên sâu chỉ nói về cấu trúc các bảng Khảo sát, cách vận hành hệ thống Survey. |

---

## Backend

Backend của hệ thống MIVA được xây dựng bằng công nghệ **NestJS** (một bộ khung xây dựng máy chủ cực kỳ chặt chẽ bằng ngôn ngữ TypeScript).

- **Backend dùng công nghệ gì?** NestJS, chạy trên môi trường Node.js. Nó dùng Prisma để nói chuyện với CSDL PostgreSQL.
- **Entry point (Điểm bắt đầu) nằm ở đâu?** File `backend/src/main.ts`. Khi ta gõ lệnh chạy máy chủ, máy tính sẽ đọc file này đầu tiên. File này sẽ mở một "bến cảng" mạng (thường là cổng 5000) và bắt đầu dỏng tai lắng nghe yêu cầu từ các Frontend gửi tới.
- **Application khởi động thế nào?** File `main.ts` sẽ gọi một "Quản lý tổng" tên là `AppModule` (`backend/src/app.module.ts`). Quản lý tổng này chứa sơ đồ của toàn bộ phòng ban (modules) trong hệ thống (như phòng Người Dùng, phòng Đơn Hàng).
- **Request (Yêu cầu) đi vào đâu?** Khi Frontend gửi một yêu cầu (Ví dụ: "Tạo sản phẩm mới"), yêu cầu đó đi vào bến cảng `main.ts`, sau đó đi vào một **Controller** tương ứng. Controller sẽ nhờ **Service** kiểm tra luật lệ, rồi Service gọi **Prisma** để lưu vào Database.

---

## NestJS cho người chưa biết

Nếu bạn là một lập trình viên Frontend, hoặc một người đang học việc nhìn vào Backend, đây là ý nghĩa thực sự của các file trong cấu trúc NestJS của MIVA:

- **Module (`.module.ts`)**: Giống như **phòng ban** của một công ty. Ví dụ `UserModule` là Phòng nhân sự, chuyên lo chuyện đăng nhập, tài khoản. Nó gom tất cả các nhân viên (Controller, Service) liên quan đến User vào chung một chỗ.
- **Controller (`.controller.ts`)**: Giống như **Nhân viên tiếp tân**. File này chuyên đứng nghe điện thoại từ Frontend gửi tới. Khi Frontend gọi API "Xóa sản phẩm số 1", Controller nhận điện thoại, nhưng nó không tự làm mà nhờ Service làm.
- **Service (`.service.ts`)**: Giống như **Chuyên viên nghiệp vụ (Người làm việc thật)**. Nó nhận lệnh từ Controller, sau đó suy nghĩ logic (Ví dụ: "Kiểm tra xem sản phẩm đó có thuộc về người bán này không?"), tính toán tiền bạc, rồi gọi Prisma lưu kết quả.
- **DTO (Data Transfer Object)**: Giống như **Biểu mẫu điền thông tin**. Trước khi Frontend gửi dữ liệu tạo sản phẩm lên, dữ liệu phải khớp với DTO. DTO quy định: "Tên sản phẩm phải là chữ, Giá tiền phải là số". Nếu Frontend gửi sai biểu mẫu, DTO sẽ lập tức chửi và chặn lại ngay từ cửa.
- **Guard (`.guard.ts`)**: Giống như **Bảo vệ gác cổng**. Trước khi yêu cầu được gặp Controller, nó phải đi qua Guard. Guard sẽ kiểm tra thẻ nhân viên (Token) xem bạn có phải là Admin không, nếu không phải Admin thì đuổi ra ngoài (Báo lỗi 403 Forbidden).
- **Decorator (`@...`)**: Là những cái nhãn dán bắt đầu bằng chữ `@`. Ví dụ dán `@Get()` lên một hàm nghĩa là dán nhãn "Hàm này chuyên nhận yêu cầu lấy dữ liệu". Dán `@Roles(UserRole.vendor)` nghĩa là dán cái bảng "Chỉ có Chủ shop mới được vào đây".
- **Dependency Injection (Tiêm phụ thuộc)**: Đây là một kỹ thuật lắp ghép. Controller không cần tự tạo ra Service. Nó chỉ cần nói "Tôi cần một anh chuyên viên ProductService", hệ thống NestJS sẽ tự động bắt một anh Service nhét (tiêm) vào cho Controller xài.

---

## Giải thích Backend theo Module

Dưới đây là cây thư mục THỰC TẾ các phòng ban xử lý nghiệp vụ của MIVA (`backend/src/app/`):

```text
backend/src/app/
├── auth/             # Xác thực đa vai trò (Đăng nhập, Đăng ký, Cookie/JWT theo từng cổng)
├── admins/           # Hồ sơ Quản trị viên
├── clients/          # Khởi tạo tài khoản Khách hàng cho AuthModule
├── vendors/          # Quản lý gian hàng, phê duyệt đăng ký & gia hạn gói kinh doanh
├── employees/        # Quản lý hồ sơ Nhân sự, phòng ban, phân quyền & lịch phân ca trực
├── users/            # Quản trị tập trung tài khoản & upload ảnh đại diện
├── categories/       # Quản lý Danh mục ngành hàng
├── products/         # Quản lý Sản phẩm (kèm Màu sắc, Biến thể kích cỡ & Yêu thích)
├── cart/             # Quản lý Giỏ hàng của khách
├── orders/           # Tách đơn theo Shop (batchCode), đóng gói Vendor, điều phối & hoàn tiền
├── shipping/         # Quản lý Vận đơn & hành trình giao nhận nội bộ MIVA Express
├── payments/         # Xử lý trạng thái Thanh toán & đối soát hoàn tiền
├── vouchers/         # Khuyến mãi toàn sàn & khuyến mãi riêng từng Shop, ví Voucher khách hàng
├── reviews/          # Đánh giá sản phẩm sau khi đơn hoàn tất
├── surveys/          # Hệ thống Khảo sát trải nghiệm khách hàng & đối tác (Survey CRM)
├── notifications/    # Thông báo nội bộ & khách hàng
├── reports/          # Báo cáo thống kê doanh thu, dòng tiền, thuế sàn & phân tích khách hàng
├── addresses/        # Sổ địa chỉ nhận hàng của khách
├── realtime/         # Đồng bộ sự kiện thời gian thực qua WebSocket (Socket.IO)
├── app.controller.ts # Healthcheck & thông tin chung của dịch vụ
└── app.module.ts     # Module gốc kết nối toàn bộ phân hệ trên
```

Khi Developer muốn sửa một tính năng, họ phải tìm đến đúng thư mục Module của tính năng đó. Dưới đây là phân tích chi tiết một module mẫu để hiểu cách dòng chảy dữ liệu diễn ra:

### Product Module (Xử lý Sản phẩm)

#### Mục đích
Là trung tâm tiếp nhận mọi hành động liên quan đến hàng hóa. Khách hàng xem danh sách hàng hóa, Chủ shop đăng bán mặt hàng mới, Admin khóa mặt hàng vi phạm, tất cả đều chạy qua phòng ban này.

#### Cấu trúc file thực tế
```text
products/
├── dto/
│   ├── create-product.dto.ts  # Biểu mẫu: Quy định khi tạo sản phẩm cần gửi Tên, Mô tả
│   ├── get-product.dto.ts     # Biểu mẫu: Quy định khi tìm kiếm thì cần gửi Trang số mấy
│   └── update-product.dto.ts  # Biểu mẫu: Quy định khi sửa sản phẩm
├── products.controller.ts     # Chỗ đứng chờ các yêu cầu API gửi tới
├── products.service.ts        # Não bộ xử lý các yêu cầu
└── products.module.ts         # Khai báo sự tồn tại của phòng ban này
```

#### Dữ liệu đi vào và đi ra như thế nào?

1. **Giao tiếp (Controller)**: Mở file `products.controller.ts`, bạn sẽ thấy các nhãn dán như `@Post() createProduct` có gắn bảng bảo vệ `@Roles(UserRole.vendor)`. Nghĩa là khi Chủ shop bấm "Lưu sản phẩm", dữ liệu (Tên áo, Giá) đi từ Web Chủ shop bay xuống trúng ngay chỗ này. Nó chặn không cho Khách hàng bình thường gọi vào.
2. **Xử lý (Service)**: Controller vứt dữ liệu cho file `products.service.ts`. Trong file này chứa các hàm thực tế như `createProduct()`. 
3. **Logic**: Service này sử dụng công cụ kiểm tra chữ (để biến tên "Áo Sơ Mi" thành đường dẫn "ao-so-mi"). Nó cũng kiểm tra xem cái áo đó đã tồn tại chưa (`existingProduct`). 
4. **Database**: Cuối cùng, Service gọi công cụ Prisma (`this.extended.create()`) để ghi dòng chữ "Áo Sơ Mi" vào sổ sách PostgreSQL thật sự.
5. **Đi ra**: Sổ sách ghi xong, Service báo OK, Controller lấy chữ OK đó bưng ngược lên (Response) cho trang web Chủ shop. Web nhận được sẽ hiện chữ màu xanh lá: "Đã thêm sản phẩm thành công!".
