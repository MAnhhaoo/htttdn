import { useState, useEffect } from 'react';
import { Store, AlertCircle } from 'lucide-react';
import { SurveyQuestionBuilder } from '@shared/components/surveys/SurveyQuestionBuilder';
import { surveyService } from '../../../services/surveyService';
import { useToast } from '../../../components/ui';
import VendorSurveyScheduleSidebar from './VendorSurveyScheduleSidebar';

const CUSTOM_TOPIC_LABEL = 'Khác (Tự nhập chủ đề)';

function normalizeTemplateQuestions(questions) {
  if (!Array.isArray(questions)) return [];
  return questions.map((q, idx) => ({
    id: String(idx + 1),
    question: q.question || '',
    type: q.type || 'rating',
    required: Boolean(q.required),
    options: Array.isArray(q.options) ? [...q.options] : [],
  }));
}

export default function VendorSurveyCreateTab({ onCreated, onCancel }) {
  const { toast } = useToast();

  const [vendorTopics, setVendorTopics] = useState([CUSTOM_TOPIC_LABEL]);
  const [shopTemplates, setShopTemplates] = useState([]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(CUSTOM_TOPIC_LABEL);
  const [customTopic, setCustomTopic] = useState('');
  const [audienceType, setAudienceType] = useState('vendor_buyers');
  const [triggerType, setTriggerType] = useState('manual');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [questions, setQuestions] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    surveyService
      .getTemplates('shop')
      .then((res) => {
        if (!mounted) return;
        const raw = res?.data ?? res;
        const apiTopics = Array.isArray(raw?.topics) ? raw.topics : [];
        const apiTemplates = Array.isArray(raw?.templates) ? raw.templates : [];

        const mergedTopics = apiTopics.includes(CUSTOM_TOPIC_LABEL)
          ? apiTopics
          : [...apiTopics, CUSTOM_TOPIC_LABEL];
        setVendorTopics(mergedTopics);
        setShopTemplates(apiTemplates);

        if (apiTemplates.length > 0) {
          const first = apiTemplates[0];
          setSelectedTopic(first.topic || mergedTopics[0]);
          setTitle(first.title || '');
          setDescription(first.description || '');
          setImageUrl(first.imageUrl || '');
          setAudienceType(first.audienceType || 'vendor_buyers');
          setTriggerType(first.triggerType || 'manual');
          setQuestions(normalizeTemplateQuestions(first.questions));
        }
      })
      .catch(() => {
        // Fallback silently to custom topic mode
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleTopicSelect = (topic) => {
    setSelectedTopic(topic);
    const preset = shopTemplates.find((tpl) => tpl.topic === topic);
    if (preset) {
      setTitle(preset.title || topic);
      setDescription(preset.description || '');
      if (preset.imageUrl) setImageUrl(preset.imageUrl);
      if (preset.audienceType) setAudienceType(preset.audienceType);
      if (preset.triggerType) setTriggerType(preset.triggerType);
      setQuestions(normalizeTemplateQuestions(preset.questions));
    } else if (topic !== CUSTOM_TOPIC_LABEL) {
      setTitle(topic);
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
          ? {
              ...q,
              options: [...(q.options || []), `Lựa chọn ${(q.options || []).length + 1}`],
            }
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
              options: (q.options || []).map((opt, oi) => (oi === optIndex ? val : opt)),
            }
          : q,
      ),
    );
  };

  const handleRemoveOption = (qIndex, optIndex) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIndex
          ? { ...q, options: (q.options || []).filter((_, oi) => oi !== optIndex) }
          : q,
      ),
    );
  };

  const handleCreateSurvey = async (activateImmediately = false) => {
    const surveyTitle =
      title.trim() || (selectedTopic === CUSTOM_TOPIC_LABEL ? customTopic.trim() : selectedTopic);
    if (!surveyTitle) {
      toast.error('Vui lòng nhập tiêu đề hoặc chủ đề khảo sát.');
      return;
    }
    if (questions.length === 0) {
      toast.error('Vui lòng thêm ít nhất một câu hỏi khảo sát.');
      return;
    }
    for (const q of questions) {
      if (!q.question.trim()) {
        toast.error('Có câu hỏi chưa nhập nội dung.');
        return;
      }
      if (
        (q.type === 'single_choice' || q.type === 'multiple_choice') &&
        (q.options || []).length < 2
      ) {
        toast.error(`Câu hỏi trắc nghiệm "${q.question}" cần ít nhất 2 đáp án.`);
        return;
      }
    }

    try {
      setSubmitting(true);
      const payload = {
        title: surveyTitle,
        description: description.trim() || undefined,
        imageUrl: imageUrl && imageUrl.trim().startsWith('http') ? imageUrl.trim() : undefined,
        scope: 'vendor',
        audienceType,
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

      const res = await surveyService.createSurvey(payload);
      const created = res?.data || res;

      if (activateImmediately && created?.id) {
        await surveyService.changeStatus(created.id, 'active');
      }

      toast.success(
        activateImmediately
          ? 'Khảo sát đã được kích hoạt và gửi thông báo tới khách hàng!'
          : 'Đã lưu bản nháp khảo sát thành công!',
      );
      onCreated?.();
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
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Store className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            1. Thông tin khảo sát &amp; Chủ đề mẫu
          </h3>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Chọn chủ đề khảo sát theo gợi ý nghiệp vụ:
            </label>
            <div className="flex flex-wrap gap-2">
              {vendorTopics.map((topic) => (
                <button
                  type="button"
                  key={topic}
                  onClick={() => handleTopicSelect(topic)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                    selectedTopic === topic
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          {selectedTopic === CUSTOM_TOPIC_LABEL && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Chủ đề tùy chỉnh
              </label>
              <input
                type="text"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Nhập chủ đề khảo sát riêng của Shop..."
                className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-slate-800 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tiêu đề khảo sát <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Nhập tiêu đề hoặc chọn từ danh sách chủ đề trên..."
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mô tả lời mời (hiển thị trong thông báo khách hàng)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Kính chào Quý khách! Để nâng cao chất lượng sản phẩm và trải nghiệm mua sắm..."
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-none focus:border-indigo-500 text-slate-800 dark:text-slate-100 resize-none"
            />
          </div>

          <div className="pt-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Đối tượng khách hàng được khảo sát:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                  audienceType === 'vendor_buyers'
                    ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-500'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="audienceType"
                  value="vendor_buyers"
                  checked={audienceType === 'vendor_buyers'}
                  onChange={() => setAudienceType('vendor_buyers')}
                  className="mt-1 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                    Tất cả khách từng mua hàng
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Khách hàng đã từng đặt ít nhất một đơn hàng tại Shop.
                  </div>
                </div>
              </label>

              <label
                className={`p-3.5 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                  audienceType === 'vendor_completed_buyers'
                    ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-500'
                    : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="audienceType"
                  value="vendor_completed_buyers"
                  checked={audienceType === 'vendor_completed_buyers'}
                  onChange={() => setAudienceType('vendor_completed_buyers')}
                  className="mt-1 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                    Khách đã hoàn thành đơn
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Khách đã nhận hàng thành công (đơn Hoàn tất).
                  </div>
                </div>
              </label>
            </div>

            <div className="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                <strong>Quy tắc nghiệp vụ:</strong> Shop chỉ được khảo sát khách hàng đã mua sản phẩm tại gian hàng của mình.
              </span>
            </div>
          </div>
        </div>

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

      <VendorSurveyScheduleSidebar
        triggerType={triggerType}
        onTriggerTypeChange={setTriggerType}
        startDate={startDate}
        onStartDateChange={setStartDate}
        endDate={endDate}
        onEndDateChange={setEndDate}
        submitting={submitting}
        onActivate={() => handleCreateSurvey(true)}
        onSaveDraft={() => handleCreateSurvey(false)}
        onCancel={onCancel}
      />
    </div>
  );
}
