import { useState, useEffect, useCallback } from 'react';
import {
  Mail,
  Phone,
  MapPin,
  CreditCard,
  Calendar,
  Clock,
  ShieldCheck,
  Check,
  Loader2,
  Edit3,
  Save,
  Upload,
  Trash2,
} from 'lucide-react';
import { useToast } from '@shared/components/ui';
import { normalizeEmployeePermissions } from '@shared/utils/formatHelpers';
import { profileApi } from '../../api/axiosClient';
import { useAuth } from '../../contexts/AuthContext';

export const MyProfilePage = () => {
  const { toast } = useToast();
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Edit profile state
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      const res = await profileApi.getProfile();
      setProfile(res);
      setPhone(res.phone || '');
      setAddress(res.address || '');
      setAvatarUrl(res.avatarUrl || '');
      updateUser({
        fullName: res.fullName,
        phone: res.phone,
        address: res.address,
        avatarUrl: res.avatarUrl || null,
        department: res.department,
        position: res.position,
      });
    } catch {
      toast.error('Không thể tải thông tin hồ sơ nhân viên.');
    } finally {
      setLoading(false);
    }
  }, [toast, updateUser]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingAvatar(true);
      const uploadedUrl = await profileApi.uploadAvatar(file);
      if (uploadedUrl) {
        setAvatarUrl(uploadedUrl);
      }
    } catch {
      toast.error('Không thể tải ảnh đại diện lên');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleCancelEdit = () => {
    setPhone(profile?.phone || '');
    setAddress(profile?.address || '');
    setAvatarUrl(profile?.avatarUrl || '');
    setEditing(false);
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const nextAvatarUrl = avatarUrl.trim() || null;
      await profileApi.updateProfile({
        phone,
        address,
        avatarUrl: nextAvatarUrl,
      });
      updateUser({
        phone,
        address,
        avatarUrl: nextAvatarUrl,
      });
      setMsg('Cập nhật thông tin liên hệ thành công!');
      toast.success('Cập nhật thông tin liên hệ thành công!');
      setEditing(false);
      setTimeout(() => setMsg(''), 3000);
      fetchProfile();
    } catch {
      toast.error('Không thể cập nhật thông tin hồ sơ');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#1A3A2C] dark:text-[#DEC47E]" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="p-6 text-center text-slate-500 dark:text-slate-400 text-sm">
        Không thể tải thông tin hồ sơ nhân viên.
      </div>
    );
  }

  const perms = profile.permissions || {};
  const sch = perms.schedule || {};
  const sName = sch.shiftName || 'Ca hành chính tiêu chuẩn';
  const sStart = sch.shiftStart || '08:30';
  const sEnd = sch.shiftEnd || '16:30';
  const sHours = Number(sch.shiftHours || 8);
  const rawDept = String(profile.department || '').trim();
  const formattedDepartment = rawDept
    ? /^phòng\b/i.test(rawDept)
      ? rawDept
      : `Phòng ${rawDept}`
    : '';

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          Hồ Sơ Nhân Sự &amp; Phân Ca Trực
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
          Xem thông tin nhân sự, hợp đồng làm việc, ca trực được phân công và phạm vi phân quyền
        </p>
      </div>

      {msg && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      <div className="space-y-6">
        {/* Main Profile Card */}
        <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#1A3A2C] to-[#2A5C4A] text-[#DEC47E] border border-[#C9A84C]/35 font-extrabold text-2xl flex items-center justify-center shadow-md overflow-hidden shrink-0">
                {(editing ? avatarUrl.trim() : profile.avatarUrl) ? (
                  <img
                    src={editing ? avatarUrl.trim() : profile.avatarUrl}
                    alt={profile.fullName}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  profile.fullName?.[0]?.toUpperCase() || 'E'
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {profile.fullName}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35">
                    {profile.status === 'active' ? 'Đang hoạt động' : 'Tạm khóa'}
                  </span>
                </div>
                <p className="text-xs font-mono font-bold text-[#1A3A2C] dark:text-[#DEC47E] mt-0.5">
                  Mã NV: {profile.employeeCode}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {profile.position}
                  {formattedDepartment ? ` • ${formattedDepartment}` : ''}
                </p>
              </div>
            </div>

            <div>
              {!editing ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E]" />
                  Cập nhật liên hệ
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
                >
                  Hủy
                </button>
              )}
            </div>
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6">
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Thông Tin Liên Hệ &amp; Định Danh
              </h4>

              <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Email: <strong className="text-slate-900 dark:text-white">{profile.email}</strong>
                </span>
              </div>

              {editing ? (
                <form onSubmit={handleUpdate} className="space-y-3 pt-1">
                  <div>
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      Ảnh Đại Diện
                    </span>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="employee-avatar-upload"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#2A5C4A]"
                      >
                        {uploadingAvatar ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2A5C4A] dark:text-[#DEC47E]" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-[#2A5C4A] dark:text-[#DEC47E]" />
                        )}
                        {uploadingAvatar ? 'Đang tải...' : 'Chọn ảnh'}
                        <input
                          id="employee-avatar-upload"
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFileChange}
                          disabled={uploadingAvatar}
                          className="sr-only"
                        />
                      </label>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Xóa
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="employee-profile-phone"
                      className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Số Điện Thoại
                    </label>
                    <input
                      id="employee-profile-phone"
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg px-3 py-1.5 outline-none focus:border-[#2A5C4A] dark:focus:border-[#C9A84C]"
                      placeholder="0912345678"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="employee-profile-address"
                      className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1"
                    >
                      Địa Chỉ
                    </label>
                    <input
                      id="employee-profile-address"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white rounded-lg px-3 py-1.5 outline-none focus:border-[#2A5C4A] dark:focus:border-[#C9A84C]"
                      placeholder="Địa chỉ cư trú"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={saving || uploadingAvatar}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[#1A3A2C] hover:bg-[#2A5C4A] dark:bg-[#2A5C4A] dark:hover:bg-[#35755B] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleCancelEdit}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-50"
                    >
                      Hủy
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                    <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      SĐT:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {profile.phone || 'Chưa cập nhật'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                    <CreditCard className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      CCCD:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {profile.citizenId || '---'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Địa chỉ:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {profile.address || 'Chưa cập nhật'}
                      </strong>
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Hợp Đồng &amp; Lịch Phân Ca
              </h4>

              <div className="p-4 rounded-xl bg-[#FBF7EC] dark:bg-[#C9A84C]/10 border border-[#E6D39A] dark:border-[#C9A84C]/30 space-y-1.5">
                <span className="text-[11px] font-semibold text-[#8C6B1F] dark:text-[#DEC47E] block">
                  {profile.employmentType === 'part_time'
                    ? 'Hợp đồng Bán thời gian (Part-time)'
                    : 'Hợp đồng Toàn thời gian (Full-time)'}
                </span>
                <div className="flex items-center gap-2 text-sm font-bold text-[#1A3A2C] dark:text-white">
                  <Clock className="w-4 h-4 text-[#8C6B1F] dark:text-[#DEC47E] shrink-0" />
                  <span>{sName}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Khung giờ trực:{' '}
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {sStart} - {sEnd}
                  </span>{' '}
                  ({sHours} giờ/ngày)
                </p>
                {sch.note && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    Ghi chú ca: {sch.note}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-slate-300 pt-1">
                <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Ngày bắt đầu làm việc:{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {profile.hireDate
                      ? new Date(profile.hireDate).toLocaleDateString('vi-VN')
                      : '---'}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Permissions Matrix */}
        <div className="bg-white dark:bg-[#131B17] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white flex items-center gap-2 mb-2">
            <ShieldCheck className="w-4 h-4 text-[#2A5C4A] dark:text-[#DEC47E]" />
            Phạm Vi Phân Quyền Thao Tác
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Các chức năng bạn được phép truy cập và thực hiện trong hệ thống:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: 'orders_read', label: 'Xem danh sách & chi tiết đơn hàng' },
              { key: 'orders_confirm', label: 'Xác nhận đơn hàng' },
              { key: 'orders_dispatch', label: 'Chuyển đơn cho Vendor' },
              { key: 'orders_reject', label: 'Từ chối đơn chưa xác nhận' },
              { key: 'orders_issue_handle', label: 'Xử lý sự cố / Khiếu nại' },
              { key: 'shipping_manage', label: 'Điều phối vận chuyển nội bộ' },
            ].map((item) => {
              const normalizedPerms = normalizeEmployeePermissions(
                perms,
                profile.department,
              );
              const hasPerm = Boolean(normalizedPerms[item.key]);
              return (
                <div
                  key={item.key}
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                    hasPerm
                      ? 'border-[#B9D6C6] dark:border-[#2A5C4A] bg-[#EEF5F1]/70 dark:bg-[#1A3A2C]/35 text-[#1A3A2C] dark:text-[#B9D6C6]'
                      : 'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] ${
                      hasPerm
                        ? 'bg-[#1A3A2C] text-[#DEC47E]'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {hasPerm ? 'Được phép' : 'Không có quyền'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
