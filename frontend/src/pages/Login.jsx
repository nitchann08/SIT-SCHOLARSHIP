import React, { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import { HiMail, HiLockClosed } from 'react-icons/hi';

function getHomeForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'committee') return '/admin/applications';
  return '/scholarships';
}

export default function Login() {
  const { login, user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const validateForm = () => {
    const newErrors = {};

    if (!email.trim()) {
      newErrors.email = 'กรุณากรอกอีเมล';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'รูปแบบอีเมลไม่ถูกต้อง';
    }

    if (!password) {
      newErrors.password = 'กรุณากรอกรหัสผ่าน';
    } else if (password.length < 6) {
      newErrors.password = 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      const loggedInUser = await login(email, password);
      toast.success('เข้าสู่ระบบสำเร็จ');
      navigate(getHomeForRole(loggedInUser.role));
    } catch (error) {
      console.error(error);
      const msg = error.response?.data?.message || 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen py-12 flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-500">กำลังโหลง...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to={getHomeForRole(user.role)} replace />;
  }

  return (
    <div className="min-h-screen py-12 flex flex-col justify-center items-center px-4 bg-gray-50">
      <div className="max-w-md w-full space-y-6">
        <div className="text-center">
          <h2 className="mt-4 text-3xl font-black text-slate-800">เข้าสู่ระบบ</h2>
          <p className="text-gray-500 text-sm mt-1">ระบบรับสมัครทุนการศึกษา คณะเทคโนโลยีสารสนเทศ</p>
        </div>

        <div className="bg-white border border-gray-100 rounded-2xl shadow-sm p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-600 block">อีเมลของมหาวิทยาลัย <span className="text-red-500">*</span></label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                  <HiMail className="w-5 h-5" />
                </span>
                <input
                  type="email"
                  className={`input-field pl-10 ${errors.email ? '!border-red-500' : ''}`}
                  placeholder="name@sit.kmutt.ac.th"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setErrors({ ...errors, email: '' }); }}
                />
              </div>
              {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-600 block">รหัสผ่าน <span className="text-red-500">*</span></label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-gray-400">
                  <HiLockClosed className="w-5 h-5" />
                </span>
                <input
                  type="password"
                  className={`input-field pl-10 ${errors.password ? '!border-red-500' : ''}`}
                  placeholder="********"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setErrors({ ...errors, password: '' }); }}
                />
              </div>
              {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password}</p>}
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 mt-6">
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}
