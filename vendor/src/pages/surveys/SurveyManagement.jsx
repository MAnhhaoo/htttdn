import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SurveyResultsPanel } from '@shared/components/surveys/SurveyResultsPanel';
import { SurveyPreviewModal } from '@shared/components/surveys/SurveyPreviewModal';
import { ExtendEndDateModal } from '@shared/components/common/ExtendEndDateModal';
import { surveyService } from '../../services/surveyService';
import { useToast } from '../../components/ui';
import VendorSurveyHeader from './components/VendorSurveyHeader';
import VendorSurveyListTable from './components/VendorSurveyListTable';
import VendorSurveyCreateTab from './components/VendorSurveyCreateTab';
import VendorSurveyInboxTab from './components/VendorSurveyInboxTab';
import VendorSurveyDeleteModal from './components/VendorSurveyDeleteModal';

function buildInitialVendorAnswers(detail) {
  const initAns = {};
  if (Array.isArray(detail?.answers)) {
    detail.answers.forEach((a) => {
      if (a.ratingValue !== null && a.ratingValue !== undefined) {
        initAns[a.questionId] = { ratingValue: a.ratingValue };
      } else if (a.textAnswer !== null && a.textAnswer !== undefined) {
        initAns[a.questionId] = { textAnswer: a.textAnswer };
      } else if (a.optionId) {
        const q = detail.survey?.questions?.find((item) => item.id === a.questionId);
        if (q?.type === 'multiple_choice') {
          initAns[a.questionId] = initAns[a.questionId] || { optionIds: [] };
          initAns[a.questionId].optionIds.push(a.optionId);
        } else {
          initAns[a.questionId] = { optionId: a.optionId };
        }
      }
    });
  }
  return initAns;
}

export default function SurveyManagement() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const respIdParam = searchParams.get('responseId');

  const [manualTab, setManualTab] = useState('list');
  const activeTab = tabParam === 'from_admin' ? 'from_admin' : manualTab;

  const [surveys, setSurveys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Main–Sub selection + live detail results state
  const [activeSurveyId, setActiveSurveyId] = useState(null);
  const [subResultsState, setSubResultsState] = useState({ key: '', data: null });

  // Full Results tab state
  const [selectedSurveyId, setSelectedSurveyId] = useState(null);
  const [surveyResults, setSurveyResults] = useState(null);
  const [resultsLoading, setResultsLoading] = useState(false);

  // Extend & delete & preview modals
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [surveyToExtend, setSurveyToExtend] = useState(null);
  const [surveyToDelete, setSurveyToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewSurvey, setPreviewSurvey] = useState(null);

  // Admin Surveys Inbox state
  const [adminInbox, setAdminInbox] = useState([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxDetailLoading, setInboxDetailLoading] = useState(false);
  const [activeInboxItem, setActiveInboxItem] = useState(null);
  const [vendorAnswers, setVendorAnswers] = useState({});
  const [inboxSubmitting, setInboxSubmitting] = useState(false);

  const selectTab = (nextTab) => {
    if (searchParams.has('tab') || searchParams.has('responseId')) {
      setSearchParams({});
    }
    setManualTab(nextTab);
  };

  const loadSurveys = useCallback(
    async (filterValue = statusFilter) => {
      try {
        setLoading(true);
        const params = {};
        if (filterValue !== 'all') params.status = filterValue;
        const res = await surveyService.getMine(params);
        const items = res?.list || (Array.isArray(res) ? res : []);
        setSurveys(items);
      } catch {
        toast.error('Không tải được danh sách khảo sát.');
      } finally {
        setLoading(false);
      }
    },
    [statusFilter, toast],
  );

  const loadAdminInbox = useCallback(async () => {
    try {
      setInboxLoading(true);
      const res = await surveyService.getInbox({ page: 1, itemPerPage: 50 });
      const items =
        res?.data?.list ||
        res?.list ||
        res?.data?.items ||
        res?.items ||
        (Array.isArray(res) ? res : []);
      setAdminInbox(items);
    } catch {
      toast.error('Không tải được danh sách khảo sát từ Ban Quản Trị.');
    } finally {
      setInboxLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    const params = statusFilter !== 'all' ? { status: statusFilter } : {};
    surveyService
      .getMine(params)
      .then((res) => {
        if (!active) return;
        const items = res?.list || (Array.isArray(res) ? res : []);
        setSurveys(items);
      })
      .catch(() => {
        if (active) toast.error('Không tải được danh sách khảo sát.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, toast]);

  useEffect(() => {
    let active = true;
    surveyService
      .getInbox({ page: 1, itemPerPage: 50 })
      .then((res) => {
        if (!active) return;
        const items =
          res?.data?.list ||
          res?.list ||
          res?.data?.items ||
          res?.items ||
          (Array.isArray(res) ? res : []);
        setAdminInbox(items);
      })
      .catch(() => {
        // silent initial inbox load fallback
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredSurveys = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return surveys;
    return surveys.filter(
      (s) =>
        (s.title || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q),
    );
  }, [surveys, searchTerm]);

  const activeSurvey = useMemo(
    () => filteredSurveys.find((s) => s.id === activeSurveyId) || filteredSurveys[0] || null,
    [filteredSurveys, activeSurveyId],
  );
  const resolvedActiveSurveyId = activeSurvey?.id;
  const subResultsKey = activeSurvey
    ? `${activeSurvey.id}|${activeSurvey.status}|${activeSurvey._count?.responses || 0}|${activeSurvey.endDate || ''}|${activeSurvey.updatedAt || ''}`
    : '';
  const loadingSubResults = Boolean(subResultsKey) && subResultsState.key !== subResultsKey;
  const activeSubResultsData =
    subResultsState.key === subResultsKey ? subResultsState.data : null;

  useEffect(() => {
    if (activeTab !== 'list' || !subResultsKey || !resolvedActiveSurveyId) return undefined;
    let active = true;
    surveyService
      .getResults(resolvedActiveSurveyId)
      .then((res) => {
        if (!active) return;
        setSubResultsState({ key: subResultsKey, data: res?.data ?? res });
      })
      .catch(() => {
        if (active) setSubResultsState({ key: subResultsKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [activeTab, subResultsKey, resolvedActiveSurveyId]);

  const handleOpenAdminSurvey = useCallback(
    async (responseId) => {
      try {
        setInboxDetailLoading(true);
        try {
          await surveyService.openResponse(responseId);
        } catch {
          // ignore
        }
        const res = await surveyService.getInboxDetail(responseId);
        const detail = res?.data || res;
        setActiveInboxItem(detail);
        setVendorAnswers(buildInitialVendorAnswers(detail));
      } catch (err) {
        toast.error('Không thể mở khảo sát: ' + (err.response?.data?.message || err.message));
      } finally {
        setInboxDetailLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (tabParam !== 'from_admin' || !respIdParam) return;
    let active = true;
    surveyService
      .openResponse(respIdParam)
      .catch(() => null)
      .then(() => surveyService.getInboxDetail(respIdParam))
      .then((res) => {
        if (!active) return;
        const detail = res?.data || res;
        setActiveInboxItem(detail);
        setVendorAnswers(buildInitialVendorAnswers(detail));
      })
      .catch((err) => {
        if (active) {
          toast.error('Không thể mở khảo sát: ' + (err.response?.data?.message || err.message));
        }
      });
    return () => {
      active = false;
    };
  }, [tabParam, respIdParam, toast]);

  const handleSubmitVendorSurvey = async (e) => {
    if (e) e.preventDefault();
    if (!activeInboxItem) return;
    const qs = activeInboxItem.survey?.questions || [];
    for (const q of qs) {
      if (q.required) {
        const v = vendorAnswers[q.id];
        if (
          !v ||
          (q.type === 'rating' && !v.ratingValue) ||
          (q.type === 'single_choice' && !v.optionId) ||
          (q.type === 'multiple_choice' && (!v.optionIds || v.optionIds.length === 0)) ||
          (q.type === 'text' && (!v.textAnswer || !v.textAnswer.trim()))
        ) {
          toast.error(`Vui lòng trả lời câu hỏi bắt buộc: "${q.question}"`);
          return;
        }
      }
    }
    try {
      setInboxSubmitting(true);
      const formatted = [];
      Object.entries(vendorAnswers).forEach(([questionId, ans]) => {
        if (ans.optionIds?.length) {
          formatted.push({ questionId, optionIds: ans.optionIds });
        } else if (ans.optionId) {
          formatted.push({ questionId, optionIds: [ans.optionId] });
        } else if (ans.ratingValue !== undefined && ans.ratingValue !== null) {
          formatted.push({ questionId, ratingValue: ans.ratingValue });
        } else if (ans.textAnswer?.trim()) {
          formatted.push({ questionId, textAnswer: ans.textAnswer.trim() });
        }
      });
      await surveyService.submitResponse(activeInboxItem.id, { answers: formatted });
      toast.success('Đã gửi phản hồi khảo sát về Ban Quản Trị MIVA thành công!');
      setActiveInboxItem(null);
      setSearchParams({ tab: 'from_admin' });
      await loadAdminInbox();
    } catch (err) {
      toast.error('Không thể gửi khảo sát: ' + (err.response?.data?.message || err.message));
    } finally {
      setInboxSubmitting(false);
    }
  };

  const handleOpenResults = async (surveyId) => {
    try {
      setActiveSurveyId(surveyId);
      setSelectedSurveyId(surveyId);
      selectTab('results');
      if (surveyId === resolvedActiveSurveyId && activeSubResultsData) {
        setSurveyResults(activeSubResultsData);
      }
      setResultsLoading(true);
      const res = await surveyService.getResults(surveyId);
      setSurveyResults(res?.data ?? res);
    } catch (err) {
      toast.error('Không thể tải kết quả: ' + (err.response?.data?.message || err.message));
    } finally {
      setResultsLoading(false);
    }
  };

  const handleChangeStatus = async (surveyId, newStatus) => {
    try {
      await surveyService.changeStatus(surveyId, newStatus);
      toast.success(
        newStatus === 'active'
          ? 'Đã kích hoạt khảo sát!'
          : 'Đã đóng chương trình khảo sát.',
      );
      await loadSurveys();
      if (selectedSurveyId === surveyId && activeTab === 'results') {
        handleOpenResults(surveyId);
      }
    } catch (err) {
      toast.error(
        'Không thể cập nhật trạng thái: ' + (err.response?.data?.message || err.message),
      );
    }
  };

  const handleConfirmExtend = async (isoEnd) => {
    if (!surveyToExtend) return;
    await surveyService.extendSurvey(surveyToExtend.id, isoEnd);
    await loadSurveys();
    toast.success(
      `Đã gia hạn khảo sát "${surveyToExtend.title}" đến ${new Date(isoEnd).toLocaleDateString('vi-VN')}!`,
    );
  };

  const handleConfirmDelete = async () => {
    if (!surveyToDelete || isDeleting) return;
    const target = surveyToDelete;
    try {
      setIsDeleting(true);
      await surveyService.deleteSurvey(target.id);
      toast.success(`Đã xóa mềm khảo sát "${target.title}" khỏi danh sách quản lý.`);
      if (selectedSurveyId === target.id) {
        setSelectedSurveyId(null);
        setSurveyResults(null);
        if (activeTab === 'results') {
          selectTab('list');
        }
      }
      if (activeSurveyId === target.id) {
        setActiveSurveyId(null);
      }
      setSurveyToDelete(null);
      await loadSurveys();
    } catch (err) {
      toast.error(
        'Không thể xóa mềm khảo sát: ' + (err.response?.data?.message || err.message),
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <VendorSurveyHeader
        activeTab={activeTab}
        surveysCount={surveys.length}
        adminInboxCount={adminInbox.length}
        hasSelectedSurvey={Boolean(selectedSurveyId)}
        onSelectList={() => selectTab('list')}
        onSelectCreate={() => {
          selectTab('create');
          setActiveInboxItem(null);
        }}
        onSelectFromAdmin={() => {
          setManualTab('from_admin');
          setSearchParams({ tab: 'from_admin' });
          setActiveInboxItem(null);
          loadAdminInbox();
        }}
        onSelectResults={() => selectTab('results')}
      />

      {/* TAB 1: LIST (Main–Sub Layout) */}
      {activeTab === 'list' && (
        <VendorSurveyListTable
          surveys={filteredSurveys}
          loading={loading}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          statusFilter={statusFilter}
          onStatusFilterChange={(val) => {
            setLoading(true);
            setStatusFilter(val);
          }}
          activeSurvey={activeSurvey}
          onSelectSurvey={setActiveSurveyId}
          subResultsData={activeSubResultsData}
          loadingSubResults={loadingSubResults}
          onCreateClick={() => selectTab('create')}
          onExtend={(survey) => {
            setSurveyToExtend(survey);
            setExtendModalOpen(true);
          }}
          onOpenResults={handleOpenResults}
          onPreview={setPreviewSurvey}
          onChangeStatus={handleChangeStatus}
          onRequestDelete={setSurveyToDelete}
        />
      )}

      {/* TAB 2: CREATE SURVEY */}
      {activeTab === 'create' && (
        <VendorSurveyCreateTab
          onCreated={() => {
            loadSurveys();
            selectTab('list');
          }}
          onCancel={() => selectTab('list')}
        />
      )}

      {/* TAB 3: RESULTS */}
      {activeTab === 'results' && (
        <SurveyResultsPanel
          loading={resultsLoading}
          surveyResults={surveyResults}
          onBack={() => selectTab('list')}
        />
      )}

      {/* TAB 4: SURVEYS FROM ADMIN (Main–Sub Layout) */}
      {activeTab === 'from_admin' && (
        <VendorSurveyInboxTab
          adminInbox={adminInbox}
          inboxLoading={inboxLoading}
          inboxDetailLoading={inboxDetailLoading}
          activeInboxItem={activeInboxItem}
          vendorAnswers={vendorAnswers}
          inboxSubmitting={inboxSubmitting}
          onOpenSurvey={handleOpenAdminSurvey}
          onCloseSurvey={() => {
            setActiveInboxItem(null);
            setSearchParams({ tab: 'from_admin' });
          }}
          onUpdateAnswer={(questionId, value) =>
            setVendorAnswers((prev) => ({ ...prev, [questionId]: value }))
          }
          onSubmitSurvey={handleSubmitVendorSurvey}
        />
      )}

      <SurveyPreviewModal survey={previewSurvey} onClose={() => setPreviewSurvey(null)} />

      <ExtendEndDateModal
        isOpen={extendModalOpen && Boolean(surveyToExtend)}
        onClose={() => setExtendModalOpen(false)}
        title={`Gia hạn khảo sát: ${surveyToExtend?.title || ''}`}
        itemTitle={surveyToExtend?.title}
        currentEndDate={surveyToExtend?.endDate}
        onConfirm={handleConfirmExtend}
      />

      <VendorSurveyDeleteModal
        survey={surveyToDelete}
        isDeleting={isDeleting}
        onClose={() => setSurveyToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
