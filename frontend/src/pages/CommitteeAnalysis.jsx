import React, { useState, useEffect } from 'react';
import axiosInstance from '../api/axios';
import { toast } from 'react-hot-toast';
import { HiOutlineSparkles } from 'react-icons/hi';
import { useAuth } from '../context/AuthContext';

const SCHOLARSHIP_TYPES = [
  { key: 'sit-merit', label: 'ทุนเรียนดี', icon: '🎓' },
  { key: 'sit-activity', label: 'ทุนกิจกรรมเด่น', icon: '🏆' },
  { key: 'sit-work', label: 'ทุนจ้างงาน', icon: '💼' },
  { key: 'kmutt-grant', label: 'ทุนให้เปล่า', icon: '💸' },
  { key: 'kmutt-loan', label: 'ทุนกู้ยืม', icon: '📚' },
  { key: 'kmutt-special', label: 'ทุนสนับสนุนพิเศษ', icon: '⭐' },
  { key: 'international', label: 'ทุนต่างชาติ', icon: '🌍' },
];

export default function CommitteeAnalysis() {
  const { isAdmin } = useAuth();
  const [selectedType, setSelectedType] = useState(null);
  const [summary, setSummary] = useState([]);
  const [analysisResults, setAnalysisResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(null); // store type key being analyzed

  const fetchSummary = async () => {
    setLoading(true);
    try {
      const res = await axiosInstance.get('/analysis/summary');
      setSummary(res.data);
    } catch (error) {
      console.error(error);
      toast.error('ไม่สามารถดึงข้อมูลสรุปได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const handleAnalyze = async (typeKey) => {
    setSelectedType(typeKey);
    setAnalyzing(typeKey);
    setAnalysisResults(null);

    try {
      const res = await axiosInstance.get(`/analysis/analyze?scholarship_type=${typeKey}`);
      setAnalysisResults(res.data);
    } catch (error) {
      console.error(error);
      toast.error('เกิดข้อผิดพลาดในการวิเคราะห์');
    } finally {
      setAnalyzing(null);
    }
  };

  const getTypeInfo = (key) => SCHOLARSHIP_TYPES.find(t => t.key === key) || { label: key, icon: '📋' };

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-green-600 bg-green-50';
    if (score >= 60) return 'text-blue-600 bg-blue-50';
    if (score >= 40) return 'text-yellow-600 bg-yellow-50';
    return 'text-red-600 bg-red-50';
  };

  const noResults = analysisResults && (
    analysisResults.length === 0 ||
    (analysisResults.length === 1 && analysisResults[0].applicants && analysisResults[0].applicants.length === 0)
  );

  const availableTypes = SCHOLARSHIP_TYPES.filter(t => summary.some(s => s.scholarship_type === t.key));

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      {/* Header */}
      <div className="bg-gradient-to-r from-navy via-navy-light to-blue py-10 text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-semibold uppercase tracking-wider block text-white/80">ส่วนคณะกรรมการ</span>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight mt-1">วิเคราะห์ผู้สมัครด้วย AI</h1>
          <p className="text-white/70 text-sm mt-2">เลือกประเภททุนเพื่อให้ AI วิเคราะห์และจัดลำดับผู้สมัครที่เหมาะสมที่สุด</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">

        {/* Scholarship Type Cards */}
        {!analysisResults ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableTypes.map((type) => {
              const typeData = summary.find(s => s.scholarship_type === type.key);
              const totalPending = typeData ? typeData.total_pending : 0;

              return (
                <button
                  key={type.key}
                  onClick={() => handleAnalyze(type.key)}
                  disabled={analyzing !== null}
                  className="card p-6 bg-white border border-gray-100 hover:shadow-lg hover:border-navy/20 transition-all text-left group"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-3xl">{type.icon}</span>
                      <h3 className="font-bold text-slate-800 mt-2">{type.label}</h3>
                      <p className="text-sm text-gray-500 mt-1">
                        {typeData ? `${totalPending} คนรอพิจารณา` : 'ไม่มีผู้สมัคร'}
</p>
                    </div>
                    <HiOutlineSparkles className="w-6 h-6 text-navy/40 group-hover:text-navy transition" />
                  </div>

                  {typeData && typeData.scholarships && typeData.scholarships.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <p className="text-xs text-gray-400 mb-2">ทุนที่เปิดรับสมัคร:</p>
                      <div className="flex flex-wrap gap-1">
                        {typeData.scholarships.map(s => (
                          <span key={s.id} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                            {s.name} ({s.pending_count})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    <span className="btn-primary !py-2 !px-4 text-xs w-full text-center block">
                      {analyzing === type.key ? 'กำลังวิเคราะห์...' : 'วิเคราะห์ด้วย AI'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          /* Analysis Results */
          <div>
            <button
              onClick={() => { setAnalysisResults(null); setSelectedType(null); }}
              className="mb-4 text-navy hover:underline text-sm font-semibold"
            >
              ← กลับไปเลือกประเภททุน
            </button>

            <div className="flex items-center gap-3 mb-6">
              <span className="text-3xl">{getTypeInfo(selectedType).icon}</span>
              <div>
                <h2 className="text-xl font-bold text-slate-800">{getTypeInfo(selectedType).label}</h2>
                <p className="text-sm text-gray-500">ผลวิเคราะห์จาก AI</p>
              </div>
            </div>

            {noResults ? (
              <div className="card p-12 text-center text-gray-500 bg-white">
                <p className="font-bold text-slate-700">ไม่พบทุนประเภทนี้</p>
              </div>
            ) : (
              <div className="space-y-6">
                {analysisResults.map((result) => (
                  <div key={result.scholarship_id} className="card bg-white border border-gray-100 overflow-hidden">
                    {/* Scholarship Header */}
                    <div className="bg-gradient-to-r from-navy to-navy-light p-6 text-white">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-bold text-lg">{result.scholarship_name}</h3>
                          <p className="text-white/70 text-sm mt-1">
                            ผู้สมัคร {result.total_applicants} คน | รับได้ {result.max_recipients || 'ไม่จำกัด'} คน
                          </p>
                        </div>
                        <span className="text-xs bg-white/20 px-3 py-1 rounded-full">
                          {result.scholarship_type}
                        </span>
                      </div>
                    </div>

                    {/* Applicants Ranked */}
                    {!result.applicants || result.applicants.length === 0 ? (
                      <div className="p-6 text-center text-gray-500">
                        <p>ไม่มีผู้สมัคร</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-gray-100">
                        {result.applicants.map((applicant, idx) => (
                          <div key={applicant.applicant_id} className="p-6 hover:bg-gray-50 transition">
                            <div className="flex items-start gap-4">
                              {/* Rank Badge */}
                              <div className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center font-bold text-white ${
                                idx === 0 ? 'bg-yellow-500' :
                                idx === 1 ? 'bg-gray-400' :
                                idx === 2 ? 'bg-amber-600' :
                                'bg-gray-300 text-gray-600'
                              }`}>
                                {idx + 1}
                              </div>

                              {/* Applicant Info */}
                              <div className="flex-grow min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  <span className="font-bold text-slate-800">{applicant.name}</span>
                                  <span className="text-sm text-gray-500">({applicant.student_id})</span>
                                </div>

                                {/* Score */}
                                <div className="flex items-center gap-2 mb-2">
                                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${getScoreColor(applicant.score)}`}>
                                    Score: {applicant.score}
                                  </span>
                                </div>

                                {/* Reasons */}
                                {applicant.reasons && applicant.reasons.length > 0 && (
                                  <div className="space-y-1">
                                    {applicant.reasons.map((reason, i) => (
                                      <p key={i} className="text-sm text-gray-600 flex items-start gap-1">
                                        <span className="text-navy mt-0.5">•</span>
                                        {reason}
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
