import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { api } from '../../services/api';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Sparkles, ArrowRight, ShieldCheck, UserCheck } from 'lucide-react';

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();

  const [email, setEmail] = useState('admin@talento.ai');
  const [password, setPassword] = useState('Admin@123456');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await api.post('/auth/login', { email, password });
      const { user, organization, tokens } = res.data.data;
      setAuth(user, organization, tokens.accessToken, tokens.refreshToken);

      if (user.role === 'CANDIDATE') {
        navigate('/interview/candidate');
      } else {
        navigate('/admin');
      }
    } catch (err: unknown) {
      const anyErr = err as { response?: { data?: { error?: string } } };
      setError(anyErr.response?.data?.error || 'Failed to sign in. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b14] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background glow accents */}
      <div className="absolute top-0 -left-40 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -right-40 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center z-10">
        <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 shadow-xl shadow-blue-500/25 mb-4">
          <Sparkles className="h-7 w-7 text-white" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white">TALENTO</h1>
        <p className="mt-2 text-sm text-slate-400">
          AI-Powered Assessment & Candidate Intelligence Platform
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md z-10">
        <div className="bg-slate-900/80 backdrop-blur-xl py-8 px-6 sm:px-10 shadow-2xl rounded-2xl border border-slate-800">
          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Work Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />

            <Input
              label="Password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Default Demo: admin@talento.ai</span>
              <span className="text-blue-400 font-mono">Admin@123456</span>
            </div>

            <Button type="submit" className="w-full mt-2" size="lg" isLoading={isLoading}>
              Sign In to Platform
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </form>

          {/* Quick Fill Buttons for Testing */}
          <div className="mt-6 pt-5 border-t border-slate-800">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2.5">
              Quick Test Roles:
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@talento.ai');
                  setPassword('Admin@123456');
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-200 transition-colors"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
                Admin
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('recruiter@talento.ai');
                  setPassword('Recruiter@123456');
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs bg-slate-800/80 hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-200 transition-colors"
              >
                <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                Recruiter
              </button>
            </div>
          </div>

          <div className="mt-6 text-center text-xs text-slate-400">
            Need an organization account?{' '}
            <Link to="/register" className="text-blue-400 hover:text-blue-300 font-medium">
              Create organization
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
