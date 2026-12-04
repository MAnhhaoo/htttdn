import { BaseVoucherFormModal } from '@shared/components/common/BaseVoucherFormModal';
import { categoriesApi, productsApi, promotionsApi } from '../../api';

export default function VoucherFormModal({ isOpen, onClose, voucherToEdit, onSave }) {
  return (
    <BaseVoucherFormModal
      mode="admin"
      isOpen={isOpen}
      onClose={onClose}
      voucherToEdit={voucherToEdit}
      onSave={onSave}
      fetchCategoriesFn={categoriesApi.getCategories}
      fetchAdminProductsFn={productsApi.getProducts}
      fetchCampaignsFn={promotionsApi.list}
    />
  );
}
