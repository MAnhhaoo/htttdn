import { useState, useEffect, useCallback } from 'react';
import { ClipboardList, CheckCircle2, X, AlertTriangle } from 'lucide-react';
import { SurveyResultsPanel } from '@shared/components/surveys/SurveyResultsPanel';
import { SurveyPreviewModal } from '@shared/components/surveys/SurveyPreviewModal';
import { ExtendEndDateModal } from '@shared/components/common/ExtendEndDateModal';
import { surveysApi } from '../../api';
import { Button, Modal, useToast } from '../../components/ui';
import AdminSurveyTable from './components/AdminSurveyTable';
import AdminSurveyCreateForm from './components/AdminSurveyCreateForm';

export default function SurveyManagement() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('list'); // 'list' | 'create' | 'results'
  const [surveys, setSurveys] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [targetFilter, setTargetFilter] = useState('all'); // 'all' | 'client' | 'vendor'
  const [searchTerm, setSearchTerm] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Results State
  const [selectedSurveyId, setSelectedSurveyId] = useState(null);
  const [surveyResults, setSurveyResults] = useState(null);
  const [resultsLoading, setResultsLoading] = useState(false);

  // Extend / Soft-Delete / Preview Modals State
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [surveyToExtend, setSurveyToExtend] = useState(null);
  const [surveyToDelete, setSurveyToDelete] = useState(null);
  const [deletingSurvey, setDeletingSurvey] = useState(false);
  const [previewSurvey, setPreviewSurvey] = useState(null);
  const [feedbackMsg, setFeedbackMsg] = useState(null);

  const requestKey = `${statusFilter}|${reloadKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const loading = loadedKey !== requestKey;

  const loadSurveys = useCallback(() => {
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    const params = {};
    if (statusFilter !== 'all') params.status = statusFilter;

    surveysApi
      .getSurveys(params)
      .then((res) => {
        if (!active) return;
        const items = res?.data?.list || (Array.isArray(res?.data) ? res.data : []);
        setSurveys(items);
      })
      .catch((err) => {
        if (active) {
          toast.error(err.response?.data?.message || 'Không thể tải danh sách khảo sát');
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [statusFilter, requestKey, toast]);

  const handleOpenExtendModal = (survey) => {
    setSurveyToExtend(survey);
    setExtendModalOpen(true);
  };

  const handleConfirmDeleteSurvey = async () => {
    if (!surveyToDelete) return;
    try {
      setDeletingSurvey(true);
      await surveysApi.deleteSurvey(surveyToDelete.id);
      if (selectedSurveyId === surveyToDelete.id) {
        setSelectedSurveyId(null);
        setSurveyResults(null);
      }
      toast.success(`Đã xóa mềm khảo sát "${surveyToDelete.title}" thành công`);
      setSurveyToDelete(null);
      loadSurveys();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Xóa mềm khảo sát thất bại');
    } finally {
      setDeletingSurvey(false);
    }
  };

  const handleOpenResults = async (surveyId) => {
    try {
      setSelectedSurveyId(surveyId);
      setActiveTab('results');
      setResultsLoading(true);
      const res = await surveysApi.getResults(surveyId);
      setSurveyResults(res?.data || res);
    } catch (err) {
      toast.error('Không thể tải kết quả: ' + (err.response?.data?.message || err.message));
    } finally {
      setResultsLoading(false);
    }
  };

  const handleChangeStatus = async (surveyId, newStatus) => {
    try {
      await surveysApi.changeStatus(surveyId, newStatus);
      toast.success(
        newStatus === 'active'
          ? 'Đã kích hoạt chiến dịch khảo sát thành công'
          : 'Đã đóng chiến dịch khảo sát',
      );
      loadSurveys();
      if (selectedSurveyId === surveyId) {
        handleOpenResults(surveyId);
      }
    } catch (err) {
      toast.error('Không thể cập nhật trạng thái: ' + (err.response?.data?.message || err.message));
    }
  };

  const filteredSurveys = surveys.filter((s) => {
    if (searchTerm) {
      const match = s.title?.toLowerCase().includes(searchTerm.toLowerCase());
      if (!match) return false;
    }
    if (targetFilter === 'vendor' && s.audienceType !== 'all_vendors') return false;
    if (targetFilter === 'client' && s.audienceType === 'all_vendors') return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2.5">
          <span className="p-2 bg-[#EEF5F1] dark:bg-[#1A3A2C]/60 text-[#1A3A2C] dark:text-[#DEC47E] rounded-xl border border-[#2A5C4A]/15 dark:border-[#C9A84C]/25">
            <ClipboardList className="w-6 h-6" />
          </span>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Chiến dịch Khảo sát CRM
          </h1>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Quản trị toàn bộ chiến dịch khảo sát Khách hàng (Client) và Đối tác bán hàng (Vendor).
        </p>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('list')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all ${
            activeTab === 'list'
              ? 'border-[#1A3A2C] dark:border-[#C9A84C] text-[#1A3A2C] dark:text-[#DEC47E]'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
          }`}
        >
          Tất cả khảo sát ({surveys.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('create')}
          className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all ${
            activeTab === 'create'
              ? 'border-[#1A3A2C] dark:border-[#C9A84C] text-[#1A3A2C] dark:text-[#DEC47E]'
              : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
          }`}
        >
          + Tạo khảo sát mới
        </button>
        {selectedSurveyId && (
          <button
            type="button"
            onClick={() => setActiveTab('results')}
            className={`pb-3 px-4 text-sm font-semibold border-b-2 transition-all ${
              activeTab === 'results'
                ? 'border-[#1A3A2C] dark:border-[#C9A84C] text-[#1A3A2C] dark:text-[#DEC47E]'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400'
            }`}
          >
            Thống kê kết quả
          </button>
        )}
      </div>

      {feedbackMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="text-sm font-medium">{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-600 hover:text-emerald-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: ALL SURVEYS */}
      {activeTab === 'list' && (
        <AdminSurveyTable
          surveys={filteredSurveys}
          loading={loading}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          targetFilter={targetFilter}
          onTargetFilterChange={setTargetFilter}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          onOpenResults={handleOpenResults}
          onPreview={setPreviewSurvey}
          onChangeStatus={handleChangeStatus}
          onOpenExtend={handleOpenExtendModal}
          onRequestDelete={setSurveyToDelete}
        />
      )}

      {/* TAB 2: CREATE SURVEY */}
      {activeTab === 'create' && (
        <AdminSurveyCreateForm
          onCreated={(msg) => {
            setFeedbackMsg(msg);
            loadSurveys();
            setActiveTab('list');
          }}
          onCancel={() => setActiveTab('list')}
        />
      )}

      {/* TAB 3: SHARED RESULTS PANEL */}
      {activeTab === 'results' && (
        <SurveyResultsPanel
          loading={resultsLoading}
          surveyResults={surveyResults}
          onBack={() => setActiveTab('list')}
        />
      )}

      {/* Shared Preview Modal */}
      <SurveyPreviewModal
        survey={previewSurvey}
        onClose={() => setPreviewSurvey(null)}
      />

      {/* Shared Extend End Date Modal */}
      <ExtendEndDateModal
        isOpen={extendModalOpen}
        onClose={() => setExtendModalOpen(false)}
        title={
          surveyToExtend
            ? `Gia hạn khảo sát: ${surveyToExtend.title}`
            : 'Gia hạn thời hạn khảo sát'
        }
        itemTitle={surveyToExtend?.title}
        currentEndDate={surveyToExtend?.endDate}
        onConfirm={async (isoEnd) => {
          await surveysApi.extendSurvey(surveyToExtend.id, isoEnd);
          toast.success(`Đã gia hạn khảo sát "${surveyToExtend.title}" thành công`);
          loadSurveys();
        }}
      />

      {/* Soft-Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(surveyToDelete)}
        onClose={() => !deletingSurvey && setSurveyToDelete(null)}
        title="Xóa mềm khảo sát"
        maxWidth="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSurveyToDelete(null)}
              disabled={deletingSurvey}
            >
              Hủy
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmDeleteSurvey}
              disabled={deletingSurvey}
            >
              {deletingSurvey ? 'Đang xử lý...' : 'Xác nhận xóa mềm'}
            </Button>
          </div>
        }
      >
        {surveyToDelete && (
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                Thao tác này thực hiện <strong>xóa mềm (Soft Delete)</strong>, không xóa vĩnh viễn bản ghi trong CSDL.
              </div>
            </div>
            <p className="leading-relaxed">
              Khảo sát <strong className="text-slate-900 dark:text-white">&ldquo;{surveyToDelete.title}&rdquo;</strong> sẽ được{' '}
              <strong>ẩn khỏi danh sách hiển thị</strong>, nhưng{' '}
              <strong>bảo toàn nguyên vẹn bộ câu hỏi và toàn bộ phản hồi lịch sử trong cơ sở dữ liệu (CSDL)</strong>.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
