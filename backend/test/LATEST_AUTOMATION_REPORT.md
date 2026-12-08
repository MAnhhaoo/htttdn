# Báo cáo Kết quả Chạy Automation Test Mới nhất (MIVA)

- **Thời điểm chạy**: 07:42:24 8/12/2026
- **Chế độ**: `tier=all` (Headless)
- **Tổng kết**: **28/28 PASS** (0 FAIL) trong **385.9s**

| Trạng thái | Mã kịch bản | Tầng | Thời gian | Mô tả nghiệp vụ |
| :---: | :--- | :---: | :---: | :--- |
| PASS | `jest-unit` | `unit` | 6.1s | Jest Unit Tests (19 suites / 115 tests — Services, Helpers & Controllers) |
| PASS | `jest-http-e2e` | `http` | 10.8s | Supertest HTTP E2E (Health, Catalog, Public Catalog) |
| PASS | `api-detail` | `api` | 1.9s | API Detail & Client CRUD (Addresses, Favorites, Cart, Profile) |
| PASS | `api-workflows` | `api` | 1.3s | API Workflows (Employee, Attendance, Payroll, Survey CRUD) |
| PASS | `checkout-concurrency` | `api` | 1.2s | Checkout Concurrency & Anti-Oversell Race Protection |
| PASS | `order-assignment` | `api` | 1.1s | Order & Shipment Carrier Assignment Rules |
| PASS | `product-upload` | `api` | 0.7s | Vendor Product Image Upload & MIME Security Validation |
| PASS | `vendor-approval` | `api` | 1.6s | Vendor Registration Approval, RBAC & Subscription Renewal |
| PASS | `survey-inbox` | `api` | 1.4s | Post-Checkout Survey Delivery & Respondent Isolation |
| PASS | `security-audit` | `api` | 1.7s | OWASP Security Regression (Survey Scope, RBAC, PII Mask, Pagination Cap, Upload & DTO) |
| PASS | `desktop-proxy` | `api` | 8.6s | Electron Desktop Local HTTP & Socket.IO Proxy Check |
| PASS | `soft-delete` | `browser` | 12.5s | 100% System-Wide Soft-Delete (UI + API + PostgreSQL Audit) |
| PASS | `portal-smoke` | `browser` | 54.8s | 4-Portal Route & Layout Smoke Check (Admin/Vendor/Employee/Client) |
| PASS | `api-calls` | `browser` | 53.7s | 4-Portal Live Network & Zero-Error API Audit |
| PASS | `registration-login` | `browser` | 8.2s | Client & 2-Step Vendor Registration + Approval Login Gate |
| PASS | `category-realtime` | `browser` | 6.7s | Category Management, Soft-Lock & Realtime Storefront Sync |
| PASS | `admin-voucher` | `browser` | 5.1s | Admin Platform Voucher CRUD & Validation Rules |
| PASS | `vendor-voucher` | `browser` | 8.3s | Vendor Shop Voucher CRUD, Ownership & Product Eligibility |
| PASS | `voucher-pricing` | `browser` | 14.1s | Dual Shop + Platform Voucher Stacking Formula (Card -> Cart -> Checkout) |
| PASS | `multi-vendor-payment` | `browser` | 8.6s | Multi-Vendor Split Checkout & Sequential Payment Recovery |
| PASS | `vendor-sync` | `browser` | 34.0s | Full Order Lifecycle & Realtime 3-Portal Revenue/Stock Sync |
| PASS | `notification-bell` | `browser` | 17.5s | 4-Portal Realtime Notification Bells, Employee Isolation & Reorder UI |
| PASS | `promotion-3tier` | `browser` | 11.1s | Annual 3-Tier Promotion Campaign (Main-Sub Product + Invoice Tier + Voucher & Soft-Delete) |
| PASS | `stock-import-cancel` | `browser` | 8.8s | Login Gate, Stock Import/Movement, QuantityInput, Demo Payment Retry & Cancel Restock |
| PASS | `reports-excel-pdf` | `browser` | 6.6s | Quarter/Top5-10 Analytics, Excel Export/Import (.xlsx ZIP Check) & PDF Print |
| PASS | `top-products-period` | `browser` | 8.0s | Top 5 Products by Month/Quarter/Year Matrix, KPI/Chart Sync & 2-Sheet Excel (Admin & Vendor) |
| PASS | `advanced-search-gate` | `browser` | 4.5s | Advanced Search Filter Chips & Suspended Vendor Catalog/Voucher Blocking |
| PASS | `thesis-showcase` | `thesis` | 86.9s | Chế Độ Đồ Án — 8 Chương Liên Hoàn (4 Cổng • 5 Vai trò • HUD • Soft-Delete) |
