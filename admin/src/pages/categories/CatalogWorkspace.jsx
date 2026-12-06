import { Tags, Ticket, Sparkles } from 'lucide-react';
import { WorkspaceTabs, useWorkspaceTab } from '../../components/ui';
import CategoryManagement from './CategoryManagement';
import VoucherManagement from '../vouchers/VoucherManagement';
import PromotionManagement from '../promotions/PromotionManagement';

const CATALOG_TABS = [
  { id: 'categories', label: 'Loại sản phẩm', icon: Tags },
  { id: 'promotions', label: 'Chương trình KM năm', icon: Sparkles },
  { id: 'vouchers', label: 'Mã giảm giá Sàn', icon: Ticket },
];

export default function CatalogWorkspace() {
  const [activeTab, setActiveTab] = useWorkspaceTab(CATALOG_TABS, 'categories');

  return (
    <div className="space-y-6">
      <WorkspaceTabs
        tabs={CATALOG_TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
      />
      {activeTab === 'promotions' ? (
        <PromotionManagement />
      ) : activeTab === 'vouchers' ? (
        <VoucherManagement />
      ) : (
        <CategoryManagement />
      )}
    </div>
  );
}
