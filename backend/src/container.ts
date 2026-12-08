import { PrismaService } from './config/database.config';
import { AddressesController } from './controllers/addresses.controller';
import { AdminsController } from './controllers/admins.controller';
import { AppController } from './controllers/app.controller';
import { AuthController } from './controllers/auth.controller';
import { CartController } from './controllers/cart.controller';
import { CategoriesController } from './controllers/categories.controller';
import { EmployeesController } from './controllers/employees.controller';
import { ExcelController } from './controllers/excel.controller';
import { NotificationsController } from './controllers/notifications.controller';
import { OrdersController } from './controllers/orders.controller';
import { PaymentsController } from './controllers/payments.controller';
import { ProductsController } from './controllers/products.controller';
import { PromotionsController } from './controllers/promotions.controller';
import { ReportsController } from './controllers/reports.controller';
import { ReviewsController } from './controllers/reviews.controller';
import { ShippingController } from './controllers/shipping.controller';
import { SurveysController } from './controllers/surveys.controller';
import { UsersController } from './controllers/users.controller';
import { VendorsController } from './controllers/vendors.controller';
import { VouchersController } from './controllers/vouchers.controller';
import { createRequireAuth } from './middlewares/auth.middleware';
import { createRbacMiddleware } from './middlewares/rbac.middleware';
import { createModels } from './models';
import { RealtimeGateway } from './realtime/realtime.server';
import { RealtimeService } from './realtime/realtime.service';
import type { RouteGuards } from './routes/route-guards.type';
import { AddressesService } from './services/addresses/addresses.service';
import { AdminsService } from './services/admins/admins.service';
import { AppService } from './services/app.service';
import { AuthService, type JwtAdapter } from './services/auth/auth.service';
import { CartService } from './services/cart/cart.service';
import { CategoryService } from './services/categories/category.service';
import { ClientsService } from './services/clients/clients.service';
import { EmployeesService } from './services/employees/employees.service';
import { ExcelService } from './services/excel/excel.service';
import { NotificationsService } from './services/notifications/notifications.service';
import { OrdersService } from './services/orders/orders.service';
import { PaymentsService } from './services/payments/payments.service';
import { ProductService } from './services/products/products.service';
import { PromotionsService } from './services/promotions/promotions.service';
import { ReportsService } from './services/reports/reports.service';
import { ReviewsService } from './services/reviews/reviews.service';
import { ShippingService } from './services/shipping/shipping.service';
import { SurveysService } from './services/surveys/surveys.service';
import { UsersService } from './services/users/users.service';
import { VendorsService } from './services/vendors/vendors.service';
import { VouchersService } from './services/vouchers/vouchers.service';
import { PaginationUtilService } from './utils/pagination.util';
import { QueryUtilService } from './utils/query.util';
import { StringUtilService } from './utils/string.util';

export interface ContainerOverrides {
  prisma?: PrismaService;
  realtime?: RealtimeService;
  jwtAdapter?: JwtAdapter;
  authService?: AuthService;
  productService?: ProductService;
  categoryService?: CategoryService;
}

// Hàm khởi tạo và đấu nối toàn bộ phụ thuộc (Models -> Services -> Controllers -> Guards -> Realtime)
export function createContainer(overrides: ContainerOverrides = {}) {
  // Khởi tạo các tiện ích dùng chung (hash/slug, phân trang, tìm kiếm)
  const stringUtil = new StringUtilService();
  const paginationUtil = new PaginationUtilService();
  const queryUtil = new QueryUtilService();

  // Khởi tạo kết nối Prisma (tầng DB), danh sách Models và kênh Realtime Socket.IO
  const prisma = overrides.prisma ?? new PrismaService(stringUtil);
  const models = createModels(prisma);
  const realtime = overrides.realtime ?? new RealtimeService();

  // Core domain services
  const appService = new AppService(prisma);
  const addressesService = new AddressesService(prisma);
  const adminsService = new AdminsService(
    prisma,
    paginationUtil,
    queryUtil,
    realtime,
    models.accountDirectory,
  );
  const clientsService = new ClientsService(prisma);
  const vendorsService = new VendorsService(
    prisma,
    paginationUtil,
    queryUtil,
    realtime,
  );
  const cartService = new CartService(prisma);
  const categoryService =
    overrides.categoryService ??
    new CategoryService(
      prisma,
      paginationUtil,
      queryUtil,
      stringUtil,
      realtime,
    );
  const employeesService = new EmployeesService(prisma, stringUtil, realtime);
  const notificationsService = new NotificationsService(prisma, realtime);
  const paymentsService = new PaymentsService(prisma, realtime);
  const productService =
    overrides.productService ??
    new ProductService(prisma, paginationUtil, queryUtil, stringUtil, realtime);
  const promotionsService = new PromotionsService(prisma, realtime);
  const reportsService = new ReportsService(prisma);
  const reviewsService = new ReviewsService(prisma);
  const surveysService = new SurveysService(prisma, realtime);
  const usersService = new UsersService(
    prisma,
    realtime,
    models.accountDirectory,
  );

  // Composed domain services
  const authService =
    overrides.authService ??
    new AuthService(
      adminsService,
      clientsService,
      vendorsService,
      stringUtil,
      overrides.jwtAdapter,
      prisma,
      models.accountDirectory,
    );
  const vouchersService = new VouchersService(
    prisma,
    realtime,
    promotionsService,
  );
  const ordersService = new OrdersService(
    prisma,
    vouchersService,
    realtime,
    surveysService,
    notificationsService,
    promotionsService,
  );
  const shippingService = new ShippingService(
    prisma,
    realtime,
    ordersService,
    notificationsService,
  );
  const excelService = new ExcelService(
    prisma,
    reportsService,
    promotionsService,
  );

  const services = {
    app: appService,
    auth: authService,
    addresses: addressesService,
    admins: adminsService,
    cart: cartService,
    categories: categoryService,
    clients: clientsService,
    employees: employeesService,
    excel: excelService,
    notifications: notificationsService,
    orders: ordersService,
    payments: paymentsService,
    products: productService,
    promotions: promotionsService,
    reports: reportsService,
    reviews: reviewsService,
    shipping: shippingService,
    surveys: surveysService,
    users: usersService,
    vendors: vendorsService,
    vouchers: vouchersService,
  };

  // Controllers (C in MVC)
  const controllers = {
    app: new AppController(services.app),
    auth: new AuthController(services.auth),
    addresses: new AddressesController(services.addresses),
    admins: new AdminsController(services.admins),
    cart: new CartController(services.cart),
    categories: new CategoriesController(services.categories, services.auth),
    employees: new EmployeesController(services.employees),
    excel: new ExcelController(services.excel),
    notifications: new NotificationsController(services.notifications),
    orders: new OrdersController(services.orders),
    payments: new PaymentsController(services.payments),
    products: new ProductsController(services.products),
    promotions: new PromotionsController(services.promotions),
    reports: new ReportsController(services.reports),
    reviews: new ReviewsController(services.reviews),
    shipping: new ShippingController(services.shipping),
    surveys: new SurveysController(services.surveys),
    users: new UsersController(services.users),
    vendors: new VendorsController(services.vendors),
    vouchers: new VouchersController(services.vouchers),
  };

  // Express auth & RBAC middlewares
  const requireAuth = createRequireAuth(services.auth);
  const { requireRoles, requireActionAccess } = createRbacMiddleware(
    models.accountDirectory,
  );
  const guards: RouteGuards = {
    requireAuth: requireAuth as RouteGuards['requireAuth'],
    requireRoles: requireRoles as RouteGuards['requireRoles'],
    requireActionAccess:
      requireActionAccess as RouteGuards['requireActionAccess'],
  };

  const realtimeGateway = new RealtimeGateway(
    services.auth,
    prisma,
    realtime,
    models.accountDirectory,
  );

  // Trả về toàn bộ các thành phần đã đấu nối sẵn cho Express app và Socket.IO server
  return {
    prisma,
    models,
    realtime,
    realtimeGateway,
    services,
    controllers,
    guards,
  };
}

export type AppContainer = ReturnType<typeof createContainer>;
export type AppControllers = AppContainer['controllers'];
