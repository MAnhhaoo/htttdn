import { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, Building2, User } from 'lucide-react';
import { SurveyQuestionBuilder } from '@shared/components/surveys/SurveyQuestionBuilder';
import { surveysApi } from '../../../api';
import { useToast } from '../../../components/ui';
import {
  CUSTOM_TOPIC_LABEL,
  FALLBACK_TEMPLATES,
  normalizeTemplateQuestions,
} from './surveyConstants';
import AdminSurveyDeliverySidebar from './AdminSurveyDeliverySidebar';

export default function AdminSurveyCreateForm({ onCreated, onCancel }) {
  const { toast } = useToast();
  const defaultPreset = FALLBACK_TEMPLATES.client[0];

  const [targetType, setTargetType] = useState('client'); // 'client' | 'vendor'
  const [templatesByTarget, setTemplatesByTarget] = useState(FALLBACK_TEMPLATES);
  const [topicsByTarget, setTopicsByTarget] = useState({
    client: [defaultPreset.topic, CUSTOM_TOPIC_LABEL],
    vendor: [FALLBACK_TEMPLATES.vendor[0].topic, CUSTOM_TOPIC_LABEL],
  });
  const [title, setTitle] = useState(defaultPreset.title);
  const [description, setDescription] = useState(defaultPreset.description);
  const [imageUrl, setImageUrl] = useState(defaultPreset.imageUrl || '');
  const [selectedTopic, setSelectedTopic] = useState(defaultPreset.topic);
  const [audienceType, setAudienceType] = useState('all_users');
  const [triggerType, setTriggerType] = useState('manual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [questions, setQuestions] = useState(() =>
    normalizeTemplateQuestions(defaultPreset.questions),
  );
  const [submitting, setSubmitting] = useState(false);

  const applyPreset = useCallback((preset, fallbackTitle = '') => {
    if (preset) {
      setTitle(preset.title || fallbackTitle);
      setDescription(preset.description || '');
      setImageUrl(preset.imageUrl || '');
      setQuestions(normalizeTemplateQuestions(preset.questions));
    } else if (fallbackTitle && !fallbackTitle.includes('Khác')) {
      setTitle(fallbackTitle);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    surveysApi
      .getTemplates(targetType)
      .then((res) => {
        if (!mounted) return;
        const raw = res?.data?.data || res?.data || res;
        const list =
          Array.isArray(raw?.templates) && raw.templates.length > 0
            ? raw.templates
            : FALLBACK_TEMPLATES[targetType];
        const rawTopics =
          Array.isArray(raw?.topics) && raw.topics.length > 0
            ? raw.topics
            : list.map((t) => t.topic);
        const topicList = rawTopics.includes(CUSTOM_TOPIC_LABEL)
          ? rawTopics
          : [...rawTopics, CUSTOM_TOPIC_LABEL];

        setTemplatesByTarget((prev) => ({ ...prev, [targetType]: list }));
        setTopicsByTarget((prev) => ({ ...prev, [targetType]: topicList }));
        const firstPreset = list[0];
        if (firstPreset) {
          setSelectedTopic(firstPreset.topic);
          applyPreset(firstPreset, firstPreset.topic);
        }
      })
      .catch(() => {
        // Keep lightweight offline fallback silently
      });
    return () => {
      mounted = false;
    };
  }, [targetType, applyPreset]);

  const currentTopics = topicsByTarget[targetType] || [CUSTOM_TOPIC_LABEL];
  const currentTemplates = templatesByTarget[targetType] || FALLBACK_TEMPLATES[targetType];

  const handleTopicSelect = (topic) => {
    setSelectedTopic(topic);
    const preset = currentTemplates.find((t) => t.topic === topic);
    if (preset) {
      applyPreset(preset, topic);
    } else if (topic === CUSTOM_TOPIC_LABEL) {
      setTitle('');
      setDescription('');
    } else {
      setTitle(topic);
    }
  };

  const handleTargetTypeChange = (type) => {
    setTargetType(type);
    if (type === 'client') {
      setAudienceType('all_users');
    } else {
      setAudienceType('all_vendors');
      setTriggerType('manual');
    }
    const list = templatesByTarget[type] || FALLBACK_TEMPLATES[type];
    const firstPreset = list[0];
    if (firstPreset) {
      setSelectedTopic(firstPreset.topic);
      applyPreset(firstPreset, firstPreset.topic);
    }
  };

  const handleAddQuestion = (type) => {
    const newQ = {
      id: Date.now().toString(),
      question: '',
      type,
      required: false,
      options:
        type === 'single_choice' || type === 'multiple_choice'
          ? ['Lựa chọn 1', 'Lựa chọn 2']
          : [],
    };
    setQuestions((prev) => [...prev, newQ]);
  };

  const handleUpdateQuestion = (index, field, value) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, [field]: value } : q)),
    );
  };

  const handleRemoveQuestion = (index) => {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddOption = (qIndex) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? { ...q, options: [...(q.options || []), `Lựa chọn ${(q.options || []).length + 1}`] }
          : q,
      ),
    );
  };

  const handleUpdateOption = (qIndex, optIndex, val) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? {
              ...q,
              options: (q.options || []).map((opt, oIdx) => (oIdx === optIndex ? val : opt)),
            }
          : q,
      ),
    );
  };

  const handleRemoveOption = (qIndex, optIndex) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? { ...q, options: (q.options || []).filter((_, oIdx) => oIdx !== optIndex) }
          : q,
      ),
    );
  };

  const handleCreateSurvey = async (activateImmediately = false) => {
    const surveyTitle =
      title.trim() || (!selectedTopic.includes('Khác') ? selectedTopic : '');
    if (!surveyTitle) {
      toast.error('Vui lòng nhập tiêu đề khảo sát');
      return;
    }
    if (questions.length === 0) {
      toast.error('Vui lòng thêm ít nhất một câu hỏi khảo sát');
      return;
    }
    for (const q of questions) {
      if (!q.question.trim()) {
        toast.error('Có câu hỏi chưa nhập nội dung');
        return;
      }
      if ((q.type === 'single_choice' || q.type === 'multiple_choice') && q.options.length < 2) {
        toast.error(`Câu hỏi trắc nghiệm "${q.question}" cần ít nhất 2 đáp án`);
        return;
      }
    }

    try {
      setSubmitting(true);
      const payload = {
        title: surveyTitle,
        description: description.trim() || undefined,
        imageUrl: imageUrl && imageUrl.trim().startsWith('http') ? imageUrl.trim() : undefined,
        scope: 'platform',
        audienceType: targetType === 'vendor' ? 'all_vendors' : audienceType,
        triggerType,
        startDate: startDate ? new Date(startDate).toISOString() : undefined,
        endDate: endDate ? new Date(endDate).toISOString() : undefined,
        questions: questions.map((q, idx) => ({
          question: q.question.trim(),
          type: q.type,
          required: Boolean(q.required),
          position: idx + 1,
          options:
            q.type === 'single_choice' || q.type === 'multiple_choice'
              ? q.options.map((opt, oIdx) => ({ content: opt.trim(), position: oIdx + 1 }))
              : undefined,
        })),
      };

      const res = await surveysApi.createSurvey(payload);
      const created = res?.data?.data || res?.data || res;

      if (activateImmediately && created?.id) {
        await surveysApi.changeStatus(created.id, 'active');
      }

      const msg = activateImmediately
        ? `Khảo sát cho ${targetType === 'vendor' ? 'Đối tác Nhà bán' : 'Khách hàng'} đã kích hoạt và gửi thông báo thành công!`
        : 'Đã lưu bản nháp khảo sát thành công!';
      toast.success(msg);
      setStartDate('');
      setEndDate('');
      onCreated(msg);
    } catch (err) {
      const data = err.response?.data;
      let errorText = err.message;
      if (data?.errors) {
        if (Array.isArray(data.errors) && data.errors.length > 0) {
          errorText = data.errors
            .map((e) => e.message || e.error || JSON.stringify(e))
            .join(', ');
        } else if (typeof data.errors === 'string') {
          errorText = data.errors;
        }
      } else if (data?.message && data.message !== 'ERROR') {
        errorText = data.message;
      }
      toast.error('Lỗi tạo khảo sát: ' + errorText);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        {/* Step 1: Target Actor Selection */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#1A3A2C] dark:text-[#C9A84C]" />
            1. Chọn đối tượng khảo sát
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => handleTargetTypeChange('client')}
              className={`p-4 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                targetType === 'client'
                  ? 'border-[#1A3A2C] dark:border-[#C9A84C] bg-[#EEF5F1]/60 dark:bg-[#1A3A2C]/30 ring-2 ring-[#2A5C4A]/20'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300'
              }`}
            >
              <span
                className={`p-2 rounded-xl shrink-0 ${
                  targetType === 'client'
                    ? 'bg-[#1A3A2C] text-[#C9A84C]'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <User className="w-5 h-5" />
              </span>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Luồng 1 – Khảo sát Khách hàng (Client)
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Thu thập trải nghiệm mua sắm, thanh toán, giao hàng, đề xuất tính năng mới trên MIVA.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleTargetTypeChange('vendor')}
              className={`p-4 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                targetType === 'vendor'
                  ? 'border-[#1A3A2C] dark:border-[#C9A84C] bg-[#EEF5F1]/60 dark:bg-[#1A3A2C]/30 ring-2 ring-[#2A5C4A]/20'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:border-slate-300'
              }`}
            >
              <span
                className={`p-2 rounded-xl shrink-0 ${
                  targetType === 'vendor'
                    ? 'bg-[#1A3A2C] text-[#C9A84C]'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Building2 className="w-5 h-5" />
              </span>
              <div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Luồng 2 – Khảo sát Đối tác (Vendor)
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  Thu thập phản hồi về quản lý cửa hàng, đóng gói giao vận, chính sách nền tảng MIVA.
                </p>
              </div>
            </button>
          </div>

          {/* Preset Topics based on Target */}
          <div className="pt-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Chủ đề khảo sát mẫu từ hệ thống:
            </label>
            <div className="flex flex-wrap gap-2">
              {currentTopics.map((topic) => (
                <button
                  type="button"
                  key={topic}
                  onClick={() => handleTopicSelect(topic)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    selectedTopic === topic
                      ? 'bg-[#1A3A2C] dark:bg-[#2A5C4A] text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          {/* Title & Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tiêu đề khảo sát <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nhập tiêu đề khảo sát..."
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#2A5C4A] text-slate-800 dark:text-slate-100 font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mô tả lời mời (hiển thị trong thông báo)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ban Quản Trị MIVA trân trọng kính mời quý khách tham gia khảo sát..."
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-[#2A5C4A] text-slate-800 dark:text-slate-100 resize-none"
            />
          </div>
        </div>

        {/* Step 2: Shared Questions Builder */}
        <SurveyQuestionBuilder
          questions={questions}
          onAddQuestion={handleAddQuestion}
          onRemoveQuestion={handleRemoveQuestion}
          onUpdateQuestion={handleUpdateQuestion}
          onAddOption={handleAddOption}
          onUpdateOption={handleUpdateOption}
          onRemoveOption={handleRemoveOption}
          sectionTitle="2. Danh sách câu hỏi khảo sát"
        />
      </div>

      {/* Step 3: Delivery & Activation */}
      <AdminSurveyDeliverySidebar
        targetType={targetType}
        triggerType={triggerType}
        onTriggerTypeChange={setTriggerType}
        startDate={startDate}
        onStartDateChange={setStartDate}
        endDate={endDate}
        onEndDateChange={setEndDate}
        submitting={submitting}
        onSubmitActivate={() => handleCreateSurvey(true)}
        onSubmitDraft={() => handleCreateSurvey(false)}
        onCancel={onCancel}
      />
    </div>
  );
}
