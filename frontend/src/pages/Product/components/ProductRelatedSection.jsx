import { Link } from 'react-router-dom';
import { useProducts } from '../../../hooks/useProducts';
import ProductGrid from '../../../components/product/ProductGrid/ProductGrid';

export default function ProductRelatedSection({ categorySlug, excludeId }) {
  const { products, isLoading } = useProducts({ category: categorySlug, limit: 8 });
  const similar = products.filter((p) => p.id !== excludeId).slice(0, 4);

  if (!isLoading && similar.length === 0) return null;

  return (
    <section className="mt-16 pt-12 border-t border-light-border dark:border-dark-border">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold text-light-text dark:text-dark-text mb-1">
            Sản phẩm tương tự
          </h2>
          <p className="text-sm text-light-muted dark:text-dark-muted hidden sm:block">
            Có thể bạn cũng thích
          </p>
        </div>
        <Link
          to={`/products?category=${categorySlug}`}
          className="text-primary font-semibold hover:text-primary-dark transition-colors text-sm whitespace-nowrap"
        >
          Xem tất cả →
        </Link>
      </div>

      <ProductGrid
        products={similar}
        isLoading={isLoading}
        skeletonCount={4}
        columns={4}
      />
    </section>
  );
}
