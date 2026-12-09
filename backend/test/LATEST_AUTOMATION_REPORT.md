# Báo cáo Kết quả Chạy Automation Test Mới nhất (MIVA)

- **Thời điểm chạy**: 12:04:46 9/12/2026
- **Chế độ**: `tier=all` (Headless)
- **Tổng kết**: **4/8 PASS** (4 FAIL) trong **143.1s**

| Trạng thái | Mã kịch bản | Tầng | Thời gian | Mô tả nghiệp vụ |
| :---: | :--- | :---: | :---: | :--- |
| PASS | `registration-login` | `browser` | 8.3s | Client & 2-Step Vendor Registration + Approval Login Gate |
| FAIL | `category-realtime` | `browser` | 33.3s | Category Management, Soft-Lock & Realtime Storefront Sync |
| FAIL | `voucher-pricing` | `browser` | 44.1s | Dual Shop + Platform Voucher Stacking Formula (Card -> Cart -> Checkout) |
| PASS | `multi-vendor-payment` | `browser` | 7.3s | Multi-Vendor Split Checkout & Sequential Payment Recovery |
| FAIL | `vendor-sync` | `browser` | 11.9s | Full Order Lifecycle & Realtime 3-Portal Revenue/Stock Sync |
| FAIL | `notification-bell` | `browser` | 26.6s | 4-Portal Realtime Notification Bells, Employee Isolation & Reorder UI |
| PASS | `stock-import-cancel` | `browser` | 7.5s | Login Gate, Stock Import/Movement, QuantityInput, Demo Payment Retry & Cancel Restock |
| PASS | `advanced-search-gate` | `browser` | 4.2s | Advanced Search Filter Chips & Suspended Vendor Catalog/Voucher Blocking |
