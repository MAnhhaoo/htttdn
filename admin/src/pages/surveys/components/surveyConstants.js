export const CUSTOM_TOPIC_LABEL = 'Chủ đề khác (Tự nhập)';

export const FALLBACK_TEMPLATES = {
  client: [
    {
      topic: 'Trải nghiệm mua sắm trên MIVA',
      title: 'Khảo sát trải nghiệm mua sắm và giao diện sàn MIVA',
      description:
        'MIVA trân trọng lắng nghe ý kiến của bạn về giao diện, tính năng và trải nghiệm mua sắm chung để nâng cấp nền tảng ngày một tốt hơn.',
      imageUrl: '',
      scope: 'platform',
      audienceType: 'all_users',
      triggerType: 'manual',
      questions: [
        {
          id: '1',
          question: 'Mức độ hài lòng chung của bạn khi trải nghiệm mua sắm trên sàn MIVA?',
          type: 'rating',
          required: true,
          options: [],
        },
        {
          id: '2',
          question: 'Đóng góp ý kiến hoặc đề xuất của bạn để MIVA cải thiện chất lượng dịch vụ:',
          type: 'text',
          required: false,
          options: [],
        },
      ],
    },
  ],
  vendor: [
    {
      topic: 'Trải nghiệm quản lý cửa hàng',
      title: 'Khảo sát trải nghiệm sử dụng Cổng quản trị đối tác bán hàng (Vendor Portal)',
      description:
        'Thu thập ý kiến đóng góp của Quý đối tác về giao diện, sự tiện lợi và hiệu năng của công cụ quản lý bán hàng MIVA.',
      imageUrl: '',
      scope: 'platform',
      audienceType: 'all_vendors',
      triggerType: 'manual',
      questions: [
        {
          id: '1',
          question: 'Mức độ hài lòng của Đối tác về sự tiện lợi và tốc độ của Vendor Portal?',
          type: 'rating',
          required: true,
          options: [],
        },
        {
          id: '2',
          question: 'Góp ý của Shop để hoàn thiện cổng quản trị đối tác bán hàng:',
          type: 'text',
          required: false,
          options: [],
        },
      ],
    },
  ],
};

export const normalizeTemplateQuestions = (questions = []) =>
  questions.map((q, idx) => ({
    id: String(idx + 1),
    question: q.question || '',
    type: q.type || 'rating',
    required: Boolean(q.required),
    options: Array.isArray(q.options) ? [...q.options] : [],
  }));
