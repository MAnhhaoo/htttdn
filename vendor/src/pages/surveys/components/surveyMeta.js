export function getSurveyStatusMeta(survey) {
  const isExpired = Boolean(survey?.endDate && new Date(survey.endDate) < new Date());
  if (survey?.status === 'active') {
    return {
      key: 'active',
      label: 'ĐANG DIỄN RA',
      variant: 'success',
      isExpired,
    };
  }
  if (survey?.status === 'closed') {
    return {
      key: 'closed',
      label: 'ĐÃ ĐÓNG',
      variant: 'error',
      isExpired,
    };
  }
  return {
    key: 'draft',
    label: 'BẢN NHÁP',
    variant: 'warning',
    isExpired,
  };
}

export function getAudienceLabel(audienceType) {
  return audienceType === 'vendor_completed_buyers'
    ? 'Khách hoàn thành đơn'
    : 'Khách từng mua hàng';
}

export function getTriggerLabel(triggerType) {
  if (triggerType === 'after_order_completed') return 'Tự động khi đơn Hoàn tất';
  if (triggerType === 'after_checkout') return 'Tự động sau khi Đặt hàng';
  return 'Gửi thủ công khi kích hoạt';
}

export function getQuestionTypeLabel(type) {
  if (type === 'rating') return 'Đánh giá Sao';
  if (type === 'single_choice') return 'Chọn 1';
  if (type === 'multiple_choice') return 'Chọn nhiều';
  return 'Tự luận';
}

export function formatSurveyDate(value, fallback) {
  if (!value) return fallback;
  return new Date(value).toLocaleDateString('vi-VN');
}
