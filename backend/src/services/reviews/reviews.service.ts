import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../errors/http.error';
import { OrderStatus, ProductStatus } from '@prisma/client';

import { PrismaService } from '../../config/database.config';
import { paginatePrismaQuery } from '../../utils/pagination.util';
import { CreateReviewDto } from '../../validators/review.validator';
import { UpdateReviewDto } from '../../validators/review.validator';
import { GetReviewsPaginationDto } from '../../validators/review.validator';

// Service xử lý nghiệp vụ đánh giá sản phẩm (xem danh sách, tạo, sửa, xóa và kiểm duyệt)
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  // Lấy toàn bộ danh sách đánh giá có phân trang dành cho trang quản trị
  async listAll(query: GetReviewsPaginationDto) {
    // Trả về danh sách đánh giá đã phân trang kèm thông tin khách hàng và sản phẩm
    return paginatePrismaQuery(this.prisma.extended.review, query, {
      where: { deletedAt: null },
      include: {
        client: { select: { id: true, fullName: true, email: true } },
        product: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Lấy thống kê điểm trung bình và danh sách đánh giá cho các sản phẩm thuộc một vendor
  async listForVendor(vendorId: string, summaryOnly = false) {
    const where = {
      deletedAt: null,
      product: {
        vendorId,
        deletedAt: null,
      },
    };

    // Tính điểm sao trung bình và tổng số lượt đánh giá bằng truy vấn aggregate
    const agg = await this.prisma.extended.review.aggregate({
      where,
      _avg: { rating: true },
      _count: { _all: true },
    });

    const summary = {
      avgRating: agg._avg.rating ? Number(agg._avg.rating).toFixed(1) : '0.0',
      reviewCount: agg._count._all ?? 0,
    };

    // Nếu chỉ cần xem thống kê tổng quan thì bỏ qua truy vấn chi tiết
    if (summaryOnly) {
      // Trả về phần tổng hợp điểm đánh giá và danh sách rỗng
      return { summary, list: [] };
    }

    const list = await this.prisma.extended.review.findMany({
      where,
      include: {
        client: { select: { id: true, fullName: true, avatarUrl: true } },
        product: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    // Trả về thống kê tổng hợp cùng danh sách tối đa 200 đánh giá gần nhất của shop
    return {
      summary,
      list: list.map((r) => ({
        ...r,
        productName: r.product?.name || 'Sản phẩm của Shop',
      })),
    };
  }

  // Lấy danh sách đánh giá công khai của một sản phẩm đang hoạt động
  listByProduct(productId: string) {
    // Trả về mảng đánh giá mới nhất kèm thông tin khách hàng và phân loại (màu/size) đã mua
    return this.prisma.extended.review.findMany({
      where: {
        productId,
        deletedAt: null,
        product: { deletedAt: null, status: ProductStatus.active },
      },
      include: {
        client: { select: { id: true, fullName: true, avatarUrl: true } },
        orderDetail: {
          select: {
            productVariant: {
              select: {
                size: true,
                productColor: { select: { color: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Tạo mới đánh giá cho sản phẩm trong đơn hàng đã hoàn tất (hoặc khôi phục đánh giá đã xóa)
  async create(clientId: string, dto: CreateReviewDto) {
    // Xác minh khách hàng đã mua sản phẩm này và đơn hàng ở trạng thái hoàn thành
    const detail = await this.prisma.extended.orderDetail.findFirst({
      where: {
        id: dto.orderDetailId,
        order: { clientId, status: OrderStatus.completed },
      },
      include: {
        review: true,
        productVariant: { include: { productColor: true } },
      },
    });
    if (!detail)
      throw new ForbiddenException(
        'Chỉ được đánh giá sản phẩm trong đơn đã hoàn thành',
      );
    if (detail.review && !detail.review.deletedAt)
      throw new ConflictException('Sản phẩm trong đơn này đã được đánh giá');
    // Nếu trước đó khách đã xóa đánh giá cho dòng đơn này thì cập nhật và khôi phục lại
    if (detail.review && detail.review.deletedAt) {
      // Trả về bản ghi đánh giá vừa được khôi phục và cập nhật nội dung mới
      return this.prisma.extended.review.update({
        where: { id: detail.review.id },
        data: {
          rating: dto.rating,
          content: dto.content ?? null,
          deletedAt: null,
        },
        include: { client: { select: { id: true, fullName: true } } },
      });
    }
    // Trả về bản ghi đánh giá vừa tạo mới kèm tên khách hàng
    return this.prisma.extended.review.create({
      data: {
        clientId,
        orderDetailId: detail.id,
        productId: detail.productVariant.productColor.productId,
        rating: dto.rating,
        content: dto.content,
      },
      include: { client: { select: { id: true, fullName: true } } },
    });
  }

  // Cho phép khách hàng chỉnh sửa đánh giá do chính mình viết
  async update(clientId: string, id: string, dto: UpdateReviewDto) {
    await this.getOwned(clientId, id);
    // Trả về bản ghi đánh giá sau khi đã cập nhật
    return this.prisma.extended.review.update({ where: { id }, data: dto });
  }

  // Khách hàng tự xóa mềm đánh giá của mình
  async remove(clientId: string, id: string) {
    await this.getOwned(clientId, id);
    // Trả về bản ghi đánh giá đã được đánh dấu xóa mềm
    return this.prisma.extended.review.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // Admin kiểm duyệt và ẩn (xóa mềm) một đánh giá vi phạm bất kỳ
  async moderateRemove(id: string) {
    const review = await this.prisma.extended.review.findFirst({
      where: { id, deletedAt: null },
    });
    if (!review) throw new NotFoundException('Đánh giá không tồn tại');
    // Trả về bản ghi đánh giá sau khi bị gỡ bởi quản trị viên
    return this.prisma.extended.review.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  // Kiểm tra đánh giá có tồn tại và đúng thuộc quyền sở hữu của khách hàng hay không
  private async getOwned(clientId: string, id: string) {
    const review = await this.prisma.extended.review.findFirst({
      where: { id, clientId, deletedAt: null },
    });
    if (!review) throw new NotFoundException('Đánh giá không tồn tại');
    // Trả về bản ghi đánh giá hợp lệ thuộc về khách hàng
    return review;
  }
}
