import React, { useState, useEffect, useRef } from 'react';
import axiosInstance from '../api/axios';
import { toast } from 'react-hot-toast';
import { HiOutlineDocumentText, HiOutlineUser, HiOutlineExternalLink, HiX, HiOutlinePaperClip, HiTrash } from 'react-icons/hi';
import { useAuth } from '../context/AuthContext';

export default function CommitteeApplications() {
  const { isCommittee } = useAuth();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filtering state
  const [statusFilter, setStatusFilter] = useState('');

  // Selected Detail Modal State
  const [selectedApp, setSelectedApp] = useState(null);
  const [certFile, setCertFile] = useState(null);
  const [certUploading, setCertUploading] = useState(false);
  const [certComment, setCertComment] = useState('');
  const [certCommentError, setCertCommentError] = useState('');
  const [scholarshipCertFile, setScholarshipCertFile] = useState(null);
  const [scholarshipCertUploading, setScholarshipCertUploading] = useState(false);
  const fileInputRef = useRef(null);
  const scholarshipCertInputRef = useRef(null);

  const fetchApplications = async () => {
    setLoading(true);
    try {
      const url = statusFilter ? `/applications?status=${statusFilter}` : '/applications';
      const res = await axiosInstance.get(url);
      setApplications(res.data);
    } catch (error) {
      console.error(error);
      toast.error('ไม่สามารถดึงข้อมูลใบสมัครได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, [statusFilter]);

  const handleOpenDetailModal = (app) => {
    setSelectedApp(app);
    setCertComment(app.admin_comment || '');
    setCertCommentError('');
    setCertFile(null);
  };

  // Committee approve
  const handleCommitteeApprove = async () => {
    if (!certComment || certComment.trim() === '') {
      setCertCommentError('กรุณากรอกคำชี้แจง /เหตุผลการพิจารณา');
      return;
    }
    if (certComment.trim().length < 10) {
      setCertCommentError('กรุณากรอกคำชี้แจงอย่างน้อย 10 ตัวอักษร');
      return;
    }

    try {
      await axiosInstance.patch(`/applications/${selectedApp.id}/confirm`, {
        admin_comment: certComment
      });
      toast.success('อนุมัติการสมัครสำเร็จ');
      setSelectedApp(null);
      fetchApplications();
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || 'เกิดข้อผิดพลาดในการอนุมัติ');
    }
  };

  // Committee reject
  const handleCommitteeReject = async () => {
    if (!certComment || certComment.trim() === '') {
      setCertCommentError('กรุณากรอกเหตุผลในการปฏิเสธ');
      return;
    }
    if (certComment.trim().length < 10) {
      setCertCommentError('กรุณากรอกเหตุผลอย่างน้อย 10 ตัวอักษร');
      return;
    }

    try {
      await axiosInstance.patch(`/applications/${selectedApp.id}/reject`, {
        admin_comment: certComment
      });
      toast.success('ไม่อนุมัติการสมัครสำเร็จ');
      setSelectedApp(null);
      fetchApplications();
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || 'เกิดข้อผิดพลาดในการปฏิเสธ');
    }
  };

  const handleCertUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      toast.error('กรุณาเลือกไฟล์ PDFเท่านั้น');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('ไฟล์มีขนาดใหญ่เกิน 10 MB');
      return;
    }

    setCertUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await axiosInstance.post('/applications/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      await axiosInstance.patch(`/applications/${selectedApp.id}/certificate`, {
        certificate_url: res.data.url
      });

      toast.success('อัปโหลดหนังสือรับรองสำเร็จ');
      setCertFile(null);
      fetchApplications();
    } catch (error) {
      console.error(error);
      toast.error('เกิดข้อผิดพลาดในการอัปโหลด');
    } finally {
      setCertUploading(false);
    }
  };

  const handleCertDelete = async () => {
    if (!window.confirm('คุณต้องการลบไฟล์หนังสือรับรองที่อัปโหลดแล้วใช่หรือไม่?')) {
      return;
    }

    try {
      await axiosInstance.patch(`/applications/${selectedApp.id}/certificate`, {
        certificate_url: null
      });
      toast.success('ลบไฟล์หนังสือรับรองสำเร็จ');
      fetchApplications();
    } catch (error) {
      console.error(error);
      toast.error('เกิดข้อผิดพลาดในการลบไฟล์');
    }
  };

  // Scholarship certificate upload
  const handleScholarshipCertUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.type !== 'application/pdf') {
      toast.error('กรุณาเลือกไฟล์ PDF เท่านั้น');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('ไฟล์มีขนาดใหญ่เกิน 10 MB');
      return;
    }

    setScholarshipCertUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await axiosInstance.post('/applications/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      await axiosInstance.patch(`/applications/${selectedApp.id}/scholarship-certificate`, {
        scholarship_certificate_url: res.data.url
      });

      toast.success('อัปโหลดหนังสือรับรองทุนสำเร็จ');
      setScholarshipCertFile(null);
      // Update selectedApp to reflect the new file
      setSelectedApp(prev => ({ ...prev, scholarship_certificate_url: res.data.url }));
      fetchApplications();
    } catch (error) {
      console.error(error);
      toast.error('เกิดข้อผิดพลาดในการอัปโหลด');
    } finally {
      setScholarshipCertUploading(false);
    }
  };

  // Scholarship certificate delete
  const handleScholarshipCertDelete = async () => {
    if (!window.confirm('คุณต้องการลบไฟล์หนังสือรับรองทุนที่อัปโหลดแล้วใช่หรือไม่?')) {
      return;
    }

    try {
      await axiosInstance.patch(`/applications/${selectedApp.id}/scholarship-certificate`, {
        scholarship_certificate_url: null
      });
      toast.success('ลบไฟล์หนังสือรับรองทุนสำเร็จ');
      // Update selectedApp to reflect the deletion
      setSelectedApp(prev => ({ ...prev, scholarship_certificate_url: null }));
      fetchApplications();
    } catch (error) {
      console.error(error);
      toast.error('เกิดข้อผิดพลาดในการลบไฟล์');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'pending':
        return <span className="badge-pending">รอพิจารณา</span>;
      case 'reviewing':
        return <span className="badge-reviewing">กำลังพิจารณา</span>;
      case 'approved':
        return <span className="badge-approved">อนุมัติ</span>;
      case 'rejected':
        return <span className="badge-rejected">ไม่อนุมัติ</span>;
      case 'needs_correction':
        return <span className="badge-needs-correction">แก้ไขข้อมูล</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded bg-gray-100 text-gray-800 text-xs">{status}</span>;
    }
  };

  const getTypeLabel = (type) => {
    const types = {
      'sit-merit': 'ทุนเรียนดี',
      'sit-activity': 'ทุนกิจกรรมเด่น',
      'sit-work': 'ทุนจ้างงาน',
      'kmutt-grant': 'ทุนให้เปล่า',
      'kmutt-loan': 'ทุนกู้ยืม',
      'kmutt-special': 'ทุนสนับสนุนพิเศษ',
      'international': 'ทุนต่างชาติ'
    };
    return types[type] || type;
  };

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-navy via-navy-light to-blue py-10 text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-semibold uppercase tracking-wider block text-white/80">ส่วนคณะกรรมการ</span>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mt-1">พิจารณาใบสมัครทุนการศึกษา</h1>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">

        {/* Filter Tabs */}
        <div className="flex border-b border-gray-200 pb-1 overflow-x-auto space-x-2 mb-6">
          <button
            onClick={() => setStatusFilter('')}
            className={`px-4 py-2 font-semibold text-sm rounded-xl transition duration-150 shrink-0 ${
              statusFilter === '' ? 'bg-navy text-white' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            ทั้งหมด
          </button>
          <button
            onClick={() => setStatusFilter('pending')}
            className={`px-4 py-2 font-semibold text-sm rounded-xl transition duration-150 shrink-0 ${
              statusFilter === 'pending' ? 'bg-navy text-white' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            รอพิจารณา
          </button>
          <button
            onClick={() => setStatusFilter('reviewing')}
            className={`px-4 py-2 font-semibold text-sm rounded-xl transition duration-150 shrink-0 ${
              statusFilter === 'reviewing' ? 'bg-navy text-white' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            กำลังพิจารณา
          </button>
          <button
            onClick={() => setStatusFilter('approved')}
            className={`px-4 py-2 font-semibold text-sm rounded-xl transition duration-150 shrink-0 ${
              statusFilter === 'approved' ? 'bg-navy text-white' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            อนุมัติแล้ว
          </button>
          <button
            onClick={() => setStatusFilter('rejected')}
            className={`px-4 py-2 font-semibold text-sm rounded-xl transition duration-150 shrink-0 ${
              statusFilter === 'rejected' ? 'bg-navy text-white' : 'text-gray-500 hover:bg-gray-50'
            }`}
          >
            ไม่อนุมัติ
          </button>
        </div>

        {/* Results List */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <div className="w-10 h-10 border-4 border-navy border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-sm text-gray-500">กำลังโหลดใบสมัคร...</p>
          </div>
        ) : applications.length > 0 ? (
          <div className="space-y-4">
            {applications.map((app) => (
              <div key={app.id} className="card p-6 bg-white border border-gray-100 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 hover:shadow-md transition">
                {/* Left Side: Student Info& Scholarship */}
                <div className="space-y-3 flex-grow">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-800 text-base">{app.scholarship_name}</h3>
                    <span className="text-[10px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-lg">{getTypeLabel(app.scholarship_type)}</span>
                    {getStatusBadge(app.status)}
                  </div>

                  {/* Student details line */}
                  <div className="text-sm text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold text-slate-900">{app.first_name} {app.last_name}</span>
                    <span className="text-gray-400 font-light">|</span>
                    <span>รหัสนักศึกษา: {app.student_id}</span>
                    <span className="text-gray-400 font-light">|</span>
                    <span>สาขา: {app.department}</span>
                    <span className="text-gray-400 font-light">|</span>
                    <span className="font-semibold text-navy">GPAX: {app.gpa || '0.00'}</span>
                  </div>

                  <p className="text-xs text-gray-400 font-medium">
                    ยื่นสมัครวันที่: {new Date(app.submitted_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} น.
                  </p>
                </div>

                {/* Right Side: Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button onClick={() => handleOpenDetailModal(app)} className="btn-primary !py-2 !px-4 text-xs font-semibold">
                    เปิดตรวจพิจารณา
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card p-12 text-center text-gray-500 bg-white">
            <p className="font-bold text-slate-700">ไม่พบใบสมัครใดๆ</p>
            <p className="text-xs mt-1">ไม่มีใบสมัครที่ตรงตามเงื่อนไขตัวกรองในขณะนี้</p>
          </div>
        )}
      </div>

      {/* Evaluation Detail Modal Dialog */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100 flex flex-col">

            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-100 shrink-0">
              <div>
                <span className="text-xs font-semibold text-gray-400">พิจารณาใบสมัครเลขที่ #{selectedApp.id}</span>
                <h2 className="text-lg font-bold text-slate-800 mt-0.5">{selectedApp.scholarship_name}</h2>
              </div>
              <button onClick={() => setSelectedApp(null)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
                <HiX className="w-6 h-6" />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 space-y-6 overflow-y-auto">

              {/* Student Demographics Profile */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                  <HiOutlineUser className="w-4 h-4" /> ข้อมูลผู้สมัครรับทุน
                </h3>
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div><span className="text-gray-500">ชื่อ-นามสกุล:</span> <span className="font-bold text-slate-800">{selectedApp.first_name} {selectedApp.last_name}</span></div>
                  <div><span className="text-gray-500">รหัสนักศึกษา:</span> <span className="font-semibold text-slate-800">{selectedApp.student_id}</span></div>
                  <div><span className="text-gray-500">อีเมล:</span> <span className="text-slate-800">{selectedApp.email}</span></div>
                  <div><span className="text-gray-500">เบอร์โทรศัพท์:</span> <span className="text-slate-800">{selectedApp.phone || 'ไม่ระบุ'}</span></div>
                  <div><span className="text-gray-500">สาขาวิชา:</span> <span className="text-slate-800">{selectedApp.department} (ชั้นปีที่ {selectedApp.year_of_study})</span></div>
                  <div><span className="text-gray-500">เกรดเฉลี่ย (GPAX):</span> <span className="font-extrabold text-navy">{selectedApp.gpa || '0.00'}</span></div>
                </div>
              </div>

              {/* Statement */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                  <HiOutlineDocumentText className="w-4 h-4" /> เหตุผลความประสงค์ขอรับทุน
                </h3>
                <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-sm text-slate-700 whitespace-pre-line leading-relaxed italic">
                  "{selectedApp.statement}"
                </div>
              </div>

              {/* Household income & docs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <span className="text-xs text-gray-500">รายได้เฉลี่ยครอบครัวต่อปี</span>
                  <div className="font-bold text-slate-800">
                    {parseFloat(selectedApp.family_income).toLocaleString('th-TH')} บาท
                  </div>
                </div>
                {/* เอกสารหลักฐานแนบ */}
                {selectedApp.documents && selectedApp.documents.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-xs text-gray-500">เอกสารหลักฐานแนบ ({selectedApp.documents.length} ไฟล์)</span>
                    <div className="space-y-2">
                      {selectedApp.documents.map((doc, idx) => (
                        <a
                          key={idx}
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-navy hover:underline font-semibold flex items-center gap-1 text-sm"
                        >
                          <HiOutlineDocumentText className="w-4 h-4" />
                          {doc.label || doc.originalName}
                          <HiOutlineExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Additional Information details */}
              {selectedApp.additional_info && (
                <div className="space-y-1 text-sm">
                  <span className="text-xs text-gray-500">ข้อมูลความเดือดร้อนเพิ่มเติม</span>
                  <p className="text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-100 whitespace-pre-line">{selectedApp.additional_info}</p>
                </div>
              )}

              {/* Committee Section - for reviewing status */}
              {isCommittee() && selectedApp.status === 'reviewing' && (
                <div className="border-t border-gray-100 pt-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-800">หนังสือรับรองนักศึกษา</h3>

                  {/* Student Certificate - Read Only */}
                  <div className="border border-navy/30 rounded-xl p-4 space-y-3">
                    {selectedApp.certificate_url ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-green-600 font-medium bg-green-50 px-2 py-1 rounded-lg">อัปโหลดโดย: อาจารย์ {selectedApp.reviewer_first_name} {selectedApp.reviewer_last_name}</span>
                        </div>
                        <a
                          href={selectedApp.certificate_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-navy hover:underline text-sm font-semibold flex items-center gap-1"
                        >
                          ดูหนังสือรับรองนักศึกษา <HiOutlineExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500">ยังไม่มีหนังสือรับรองนักศึกษา</p>
                    )}
                  </div>

                  {/* Comment from Professor */}
                  {certComment && (
                    <div className="space-y-1">
                      <label className="text-xs text-gray-500">คำชี้แจง / เหตุผลจากอาจารย์ผู้พิจารณา</label>
                      <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                        {certComment}
                      </div>
                    </div>
                  )}

                  {/* Comment Input */}
                  <div className="space-y-1">
                    <label className="text-xs text-gray-500">คำชี้แจง / เหตุผลการพิจารณา <span className="text-red-500">*</span></label>
                    <textarea
                      rows="2"
                      className={`input-field text-sm ${certCommentError ? '!border-red-500' : ''}`}
                      placeholder="พิมพ์ความเห็น หรือเหตุผล... (อย่างน้อย 10 ตัวอักษร)"
                      value={certComment}
                      onChange={(e) => { setCertComment(e.target.value); setCertCommentError(''); }}
                    ></textarea>
                    {certCommentError && <p className="text-xs text-red-500 mt-1">{certCommentError}</p>}
                  </div>

                  {/* Buttons */}
                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      onClick={() => setSelectedApp(null)}
                      className="btn-outline !text-gray-600 !border-gray-300 hover:!bg-gray-50"
                    >
                      ยกเลิก
                    </button>
                    <button
                      onClick={handleCommitteeReject}
                      className="btn-outline !text-red-600 !border-red-200 hover:!bg-red-50"
                    >
                      ไม่อนุมัติ
                    </button>
                    <button
                      onClick={handleCommitteeApprove}
                      className="btn-primary !bg-green-600 hover:!bg-green-700"
                    >
                      อนุมัติ
                    </button>
                  </div>
                </div>
              )}

              {/* Committee Section - read-only comment display (for non-reviewing) */}
              {isCommittee() && selectedApp.status !== 'reviewing' && selectedApp.status !== 'approved' && selectedApp.status !== 'rejected' && (
                <div className="border-t border-gray-100 pt-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-800">หนังสือรับรองนักศึกษา</h3>

                  {/* Student Certificate - Read Only */}
                  <div className="border border-navy/30 rounded-xl p-4 space-y-2">
                    {selectedApp.certificate_url ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-green-600 font-medium bg-green-50 px-2 py-1 rounded-lg">อัปโหลดโดย: อาจารย์ {selectedApp.reviewer_first_name} {selectedApp.reviewer_last_name}</span>
                        </div>
                        <a
                          href={selectedApp.certificate_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-navy hover:underline text-sm font-semibold flex items-center gap-1"
                        >
                          ดูหนังสือรับรองนักศึกษา <HiOutlineExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-gray-500">ยังไม่มีหนังสือรับรองนักศึกษา</p>
                    )}
                  </div>

                  {/* Read-only Comment from Professor */}
                  {certComment && (
                    <div className="space-y-1">
                      <label className="text-xs text-gray-500">คำชี้แจง / เหตุผลจากอาจารย์ผู้พิจารณา</label>
                      <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                        {certComment}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Show reviewed info if already processed */}
              {(selectedApp.status === 'approved' || selectedApp.status === 'rejected') && (
                <div className="border-t border-gray-100 pt-4 space-y-3">
                  <h3 className="text-sm font-bold text-slate-800">ผลการพิจารณา</h3>
                  <div className={`rounded-xl p-4 ${selectedApp.status === 'approved' ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'}`}>
                    <p className={`font-semibold ${selectedApp.status === 'approved' ? 'text-green-800' : 'text-red-800'}`}>
                      {selectedApp.status === 'approved' ? 'อนุมัติ' : 'ไม่อนุมัติ'}
                    </p>
                    {selectedApp.admin_comment && (
                      <p className={`text-sm mt-2 ${selectedApp.status === 'approved' ? 'text-green-700' : 'text-red-700'}`}>
                        <span className="font-semibold">ความเห็น:</span> {selectedApp.admin_comment}
                      </p>
                    )}
                    {selectedApp.certificate_url && (
                      <a
                        href={selectedApp.certificate_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-sm hover:underline flex items-center gap-1 mt-2 ${selectedApp.status === 'approved' ? 'text-green-700' : 'text-red-700'}`}
                      >
                        ดูหนังสือรับรองนักศึกษา <HiOutlineExternalLink className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  );
}