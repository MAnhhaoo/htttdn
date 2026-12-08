import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useProductById } from '../../hooks/useProducts';
import { useActivePromotions } from '../../hooks/useActivePromotions';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';
import { useFavorites } from '../../hooks/useFavorites';
import { useToast } from '../../components/common/Toast/Toast';
import { formatPrice } from '../../utils/formatPrice';
import Loading from '../../components/common/Loading/Loading';
import EmptyState from '../../components/common/EmptyState/EmptyState';
import { vendorService } from '../../services/vendorService';
import { reviewService } from '../../services/reviewService';
import {
  computeProductVoucherDeal,
  buildCheckoutVoucherState,
  extractVendorLocation,
} from '../../utils/voucherPrice';
import ProductImageGallery from './components/ProductImageGallery';
import ProductInfoPurchase from './components/ProductInfoPurchase';
import ProductVendorCard from './components/ProductVendorCard';
import ProductReviewsSection from './components/ProductReviewsSection';
import ProductRelatedSection from './components/ProductRelatedSection';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { product, offers, isLoading, isError, refetch } = useProductById(id);
  const { productPromos } = useActivePromotions(product?.id ? [product.id] : []);
  const activeProductPromo = product?.id ? productPromos[product.id] || null : null;
  const { addToCart, isAdding } = useCart();
  const { isAuthenticated } = useAuth();
  const { isFavorite: checkIsFavorite, toggleFavorite: mutateToggleFavorite } = useFavorites();
  const toast = useToast();

  const [selectedColor, setSelectedColor] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [mainImgError, setMainImgError] = useState(false);
  const [vendorProfile, setVendorProfile] = useState(null);
  const isFavorite = checkIsFavorite(product?.id);
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [selectedStarFilter, setSelectedStarFilter] = useState(0);
  const [selectedVendorCode, setSelectedVendorCode] = useState(undefined);
  const [selectedPlatformCode, setSelectedPlatformCode] = useState(undefined);

  // Fetch vendor public statistics
  useEffect(() => {
    if (product?.vendor?.id) {
      vendorService
        .getPublicProfile(product.vendor.id)
        .then((res) => setVendorProfile(res))
        .catch(() => {});
    }
  }, [product?.vendor?.id]);

  // Fetch product reviews
  useEffect(() => {
    if (!product?.id) return;
    setReviewsLoading(true);
    setSelectedStarFilter(0);
    reviewService
      .getByProduct(product.id)
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.data || [];
        setReviews(list);
      })
      .catch(() => setReviews([]))
      .finally(() => setReviewsLoading(false));
  }, [product?.id]);

  // Derived image state from selected color
  const images = selectedColor?.imageUrls || [];
  const mainImageUrl = images[currentImageIndex] || null;

  const toggleFavorite = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để lưu sản phẩm yêu thích');
      navigate('/login');
      return;
    }
    try {
      const res = await mutateToggleFavorite(product.id, product);
      if (res?.favorited) {
        toast.success('Đã lưu vào yêu thích');
      } else {
        toast.success('Đã bỏ yêu thích');
      }
    } catch {
      toast.error('Lỗi khi cập nhật trạng thái yêu thích');
    }
  };

  useEffect(() => {
    if (product && product.colors?.length > 0) {
      const firstColor = product.colors[0];
      setSelectedColor(firstColor);
      setCurrentImageIndex(0);
      setMainImgError(false);
      if (firstColor.variants?.length > 0) {
        setSelectedVariant(
          firstColor.variants.find((v) => v.stock > 0) || firstColor.variants[0],
        );
      }
    }
  }, [product]);

  // Reset scroll position and manual voucher overrides when product changes
  useEffect(() => {
    setSelectedVendorCode(undefined);
    setSelectedPlatformCode(undefined);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [id]);

  const handleColorSelect = (color) => {
    setSelectedColor(color);
    setCurrentImageIndex(0);
    setMainImgError(false);
    if (color.variants?.length > 0) {
      setSelectedVariant(color.variants.find((v) => v.stock > 0) || color.variants[0]);
    } else {
      setSelectedVariant(null);
    }
    setQuantity(1);
  };

  const handleVariantSelect = (variant) => {
    setSelectedVariant(variant);
    setQuantity(1);
  };

  const handleImageNav = (delta) => {
    setCurrentImageIndex((prev) => {
      const newIndex = prev + delta;
      if (newIndex < 0) return images.length - 1;
      if (newIndex >= images.length) return 0;
      return newIndex;
    });
    setMainImgError(false);
  };

  const handleSelectImage = (idx) => {
    setCurrentImageIndex(idx);
    setMainImgError(false);
  };

  const handleAddToCart = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để thêm vào giỏ hàng');
      navigate('/login');
      return;
    }
    if (!selectedVariant) return;

    try {
      await addToCart({
        productVariantId: selectedVariant.id,
        quantity,
      });
      toast.success('Đã thêm vào giỏ hàng');
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.message;
      if (status === 401) {
        toast.info('Phiên đăng nhập đã hết hạn');
        navigate('/login');
      } else {
        toast.error(message || 'Không thể thêm vào giỏ hàng');
      }
    }
  };

  const currentPrice = selectedVariant ? Number(selectedVariant.price || 0) : 0;
  const rawLineTotal = currentPrice * quantity;
  const tier1PromoDiscount = (() => {
    if (!activeProductPromo || rawLineTotal <= 0) return 0;
    let disc =
      activeProductPromo.discountType === 'percentage'
        ? (rawLineTotal * Number(activeProductPromo.discountValue || 0)) / 100
        : Number(activeProductPromo.discountValue || 0);
    if (activeProductPromo.maxDiscountAmount) {
      disc = Math.min(disc, Number(activeProductPromo.maxDiscountAmount));
    }
    return Math.min(rawLineTotal, Math.max(0, Math.round(disc)));
  })();
  const unitAfterTier1 =
    quantity > 0 ? Math.max(0, (rawLineTotal - tier1PromoDiscount) / quantity) : currentPrice;
  const vendorId = product?.vendor?.id || product?.vendorId || 'platform';
  const deal = computeProductVoucherDeal(unitAfterTier1, quantity, offers, product?.id, {
    selectedVendorCode,
    selectedPlatformCode,
  });

  const handleVoucherChipClick = (offer) => {
    const minOrder = Number(offer.minOrderAmount || 0);
    if (minOrder > deal.originalTotal) {
      const needed = minOrder - deal.originalTotal;
      toast.info(
        `Mua thêm ${formatPrice(needed)} (đơn từ ${formatPrice(minOrder)}) để áp dụng mã ${offer.code}`,
      );
      return;
    }

    if (offer.scope === 'vendor') {
      const isCurrentlyActive = deal.vendorOffer?.code === offer.code;
      setSelectedVendorCode(isCurrentlyActive ? null : offer.code);
    } else if (offer.scope === 'platform') {
      const isCurrentlyActive = deal.platformOffer?.code === offer.code;
      setSelectedPlatformCode(isCurrentlyActive ? null : offer.code);
    }
  };

  const handleBuyNow = async () => {
    if (!isAuthenticated) {
      toast.info('Vui lòng đăng nhập để tiến hành mua hàng');
      navigate('/login');
      return;
    }
    if (!selectedVariant || selectedVariant.stock <= 0) {
      toast.error('Sản phẩm đã hết hàng hoặc chưa chọn phân loại');
      return;
    }

    setIsBuyingNow(true);
    try {
      const res = await addToCart({
        productVariantId: selectedVariant.id,
        quantity,
      });
      const cartItems = res?.items || (res?.data && res.data.items) || [];
      const targetItem =
        cartItems.find((i) => i.productVariantId === selectedVariant.id) ||
        cartItems[cartItems.length - 1];

      const voucherState = buildCheckoutVoucherState(deal, vendorId);
      if (targetItem?.id) {
        navigate('/checkout', {
          state: { cartItemIds: [targetItem.id], ...voucherState },
        });
      } else {
        navigate('/checkout', { state: voucherState });
      }
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.message;
      if (status === 401) {
        toast.info('Phiên đăng nhập đã hết hạn');
        navigate('/login');
      } else {
        toast.error(message || 'Không thể tiến hành mua ngay');
      }
    } finally {
      setIsBuyingNow(false);
    }
  };

  if (isLoading) return <Loading text="Đang tải sản phẩm..." />;
  if (isError) {
    return (
      <EmptyState
        title="Không thể tải thông tin sản phẩm"
        description="Đã xảy ra lỗi kết nối khi tải dữ liệu sản phẩm. Vui lòng thử lại."
        actionText="Thử lại"
        onAction={() => refetch()}
      />
    );
  }
  if (!product) {
    return (
      <EmptyState
        title="Không tìm thấy sản phẩm"
        description="Sản phẩm này không tồn tại hoặc đã bị xóa."
        actionText="Xem sản phẩm khác"
        onAction={() => navigate('/products')}
      />
    );
  }

  const isOutOfStock = !selectedVariant || selectedVariant.stock === 0;
  const vendorLocation = extractVendorLocation(product.vendor);
  const soldCount = Number(product.soldQuantity || 0);
  const showPreferredBadge =
    deal.hasDiscount || soldCount >= 5 || Boolean(product.vendor?.id || product.vendorId);

  const totalReviews = reviews.length;
  const avgRating =
    totalReviews > 0
      ? Number(
          (reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews).toFixed(1),
        )
      : 0;
  const starCounts = [5, 4, 3, 2, 1].reduce((acc, star) => {
    acc[star] = reviews.filter((r) => Number(r.rating) === star).length;
    return acc;
  }, {});
  const filteredReviews =
    selectedStarFilter === 0
      ? reviews
      : reviews.filter((r) => Number(r.rating) === selectedStarFilter);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-light-muted dark:text-dark-muted mb-8">
        <Link to="/" className="hover:text-primary transition-colors">
          Trang chủ
        </Link>
        <ChevronRight className="w-4 h-4 shrink-0" />
        <Link to="/products" className="hover:text-primary transition-colors">
          Sản phẩm
        </Link>
        {product.category && (
          <>
            <ChevronRight className="w-4 h-4 shrink-0" />
            <Link
              to={`/products?category=${product.category.slug}`}
              className="hover:text-primary transition-colors"
            >
              {product.category.name}
            </Link>
          </>
        )}
        <ChevronRight className="w-4 h-4 shrink-0" />
        <span className="text-light-text dark:text-dark-text font-medium truncate">
          {product.name}
        </span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <ProductImageGallery
          productName={product.name}
          images={images}
          currentImageIndex={currentImageIndex}
          mainImageUrl={mainImageUrl}
          mainImgError={mainImgError}
          onMainImgError={() => setMainImgError(true)}
          onImageNav={handleImageNav}
          onSelectImage={handleSelectImage}
          deal={deal}
          isOutOfStock={isOutOfStock}
        />

        <ProductInfoPurchase
          product={product}
          showPreferredBadge={showPreferredBadge}
          totalReviews={totalReviews}
          avgRating={avgRating}
          soldCount={soldCount}
          deal={deal}
          quantity={quantity}
          rawLineTotal={rawLineTotal}
          tier1PromoDiscount={tier1PromoDiscount}
          currentPrice={currentPrice}
          activeProductPromo={activeProductPromo}
          vendorLocation={vendorLocation}
          selectedColor={selectedColor}
          selectedVariant={selectedVariant}
          isOutOfStock={isOutOfStock}
          isAdding={isAdding}
          isBuyingNow={isBuyingNow}
          isFavorite={isFavorite}
          onVoucherChipClick={handleVoucherChipClick}
          onColorSelect={handleColorSelect}
          onVariantSelect={handleVariantSelect}
          onQuantityChange={(nextQty) => setQuantity(nextQty)}
          onQuantityExceedMax={(maxStock) =>
            toast.warning(`Chỉ còn ${maxStock} sản phẩm có sẵn trong kho`)
          }
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onToggleFavorite={toggleFavorite}
        />
      </div>

      <ProductVendorCard vendor={product.vendor} vendorProfile={vendorProfile} />

      {/* Product Description Section */}
      {product.description && (
        <section className="mt-8 bg-white dark:bg-dark-card border border-light-border dark:border-dark-border rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="bg-light-surface/70 dark:bg-dark-surface px-4 py-3 rounded-xl mb-4">
            <h2 className="text-base sm:text-lg font-bold uppercase tracking-wide text-light-text dark:text-dark-text">
              Mô Tả Sản Phẩm
            </h2>
          </div>
          <div className="prose dark:prose-invert max-w-none text-sm sm:text-base text-light-text/90 dark:text-dark-text/90 leading-relaxed whitespace-pre-line px-1">
            {product.description}
          </div>
        </section>
      )}

      <ProductReviewsSection
        totalReviews={totalReviews}
        avgRating={avgRating}
        starCounts={starCounts}
        selectedStarFilter={selectedStarFilter}
        onSelectStarFilter={setSelectedStarFilter}
        reviewsLoading={reviewsLoading}
        filteredReviews={filteredReviews}
      />

      {product?.category?.slug && (
        <ProductRelatedSection categorySlug={product.category.slug} excludeId={product.id} />
      )}

      {/* Gallery fade animation */}
      <style>{`
        @keyframes galleryFadeIn {
          from { opacity: 0.4; }
          to { opacity: 1; }
        }
        .gallery-fade-in {
          animation: galleryFadeIn 0.25s ease-out;
        }
      `}</style>
    </div>
  );
}
