import React, { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { candidateApi } from '../../services/api';
import {
  Users,
  Search,
  Mail,
  Phone,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';

interface CandidateListItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  parsedSkills?: string[];
  experienceYears?: number | null;
  totalInvitations: number;
  totalAttempts: number;
  latestAssessment: string;
  averageScore?: number | null;
  createdAt: string;
}

const DEFAULT_MOCK_CANDIDATES: CandidateListItem[] = [
  {
    id: 'cand-1',
    firstName: 'Alexandra',
    lastName: 'Deff',
    email: 'alexandra.deff@example.com',
    phone: '+1 (555) 432-8901',
    parsedSkills: ['React', 'TypeScript', 'Node.js', 'System Design', 'PostgreSQL'],
    experienceYears: 6,
    totalInvitations: 3,
    totalAttempts: 3,
    latestAssessment: 'Staff Full-Stack Architect Assessment',
    averageScore: 94.2,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'cand-2',
    firstName: 'Edwin',
    lastName: 'Adenike',
    email: 'edwin.adenike@example.com',
    phone: '+1 (555) 876-5432',
    parsedSkills: ['Python', 'FastAPI', 'PyTorch', 'Distributed Systems'],
    experienceYears: 4,
    totalInvitations: 2,
    totalAttempts: 2,
    latestAssessment: 'Senior AI Platform Engineer',
    averageScore: 88.5,
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'cand-3',
    firstName: 'Isaac',
    lastName: 'Oluwatemilorun',
    email: 'isaac.t@example.com',
    phone: '+1 (555) 234-5678',
    parsedSkills: ['Kubernetes', 'Docker', 'Go', 'Terraform', 'CI/CD'],
    experienceYears: 5,
    totalInvitations: 1,
    totalAttempts: 1,
    latestAssessment: 'Cloud Infrastructure & DevOps Lead',
    averageScore: 91.0,
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    id: 'cand-4',
    firstName: 'David',
    lastName: 'Oshodi',
    email: 'david.oshodi@example.com',
    phone: '+1 (555) 345-6789',
    parsedSkills: ['Tailwind CSS', 'Next.js', 'GraphQL', 'Jest'],
    experienceYears: 3,
    totalInvitations: 2,
    totalAttempts: 1,
    latestAssessment: 'Frontend UI/UX Specialist',
    averageScore: 82.4,
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
  },
];

export const Candidates: React.FC = () => {
  const [candidates, setCandidates] = useState<CandidateListItem[]>(DEFAULT_MOCK_CANDIDATES);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fetchCandidates = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await candidateApi.list({ search: search || undefined });
      const items = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.data?.items)
        ? res.data.data.items
        : DEFAULT_MOCK_CANDIDATES;
      setCandidates(items);
    } catch {
      // In static preview mode or offline, use sample mock candidate roster
      setCandidates(DEFAULT_MOCK_CANDIDATES);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCandidates();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCandidates();
  };

  const candidateList = Array.isArray(candidates) ? candidates : [];

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2.5">
            Candidate Intelligence Roster
            <span className="bg-[#0F392B] text-emerald-300 text-xs font-bold px-3 py-1 rounded-full border border-emerald-800/40">
              {candidateList.length} Registered
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 font-medium">
            Track candidate invites, assessment attempts, parsed skills, and evaluation scores.
          </p>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white border border-slate-100 rounded-3xl p-4 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-md">
          <Input
            placeholder="Search by candidate name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="py-2 text-xs"
          />
          <button
            type="submit"
            className="bg-[#0F392B] hover:bg-[#184E3D] text-white p-2.5 rounded-xl transition-all cursor-pointer shadow-xs"
            title="Search"
          >
            <Search className="h-4 w-4" />
          </button>
        </form>
      </div>

      {/* Candidates Table */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-20 space-y-3">
          <Loader2 className="h-8 w-8 text-[#0F392B] animate-spin" />
          <p className="text-sm text-slate-400">Loading candidate roster...</p>
        </div>
      ) : error ? (
        <div className="bg-white border border-slate-100 rounded-3xl p-8 text-center text-rose-500 shadow-sm space-y-3">
          <AlertCircle className="h-8 w-8 mx-auto mb-2 text-rose-500" />
          <p className="text-xs">{error}</p>
          <Button onClick={fetchCandidates} variant="outline" size="sm">
            Retry
          </Button>
        </div>
      ) : candidateList.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-3xl p-12 text-center space-y-3 shadow-sm">
          <Users className="h-8 w-8 mx-auto text-slate-300" />
          <h3 className="text-base font-semibold text-slate-700">No candidates found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Candidates will automatically appear here once invited to an assessment or when a resume is uploaded.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-100 rounded-3xl shadow-[0_4px_20px_rgba(0,0,0,0.02)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-100 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="p-4">Candidate Profile</th>
                  <th className="p-4">Identified Skills</th>
                  <th className="p-4">Experience</th>
                  <th className="p-4">Assessment Activity</th>
                  <th className="p-4">Avg Score</th>
                  <th className="p-4 text-right">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {candidateList.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="p-4">
                      <div className="font-bold text-slate-900 text-sm">
                        {c.firstName} {c.lastName}
                      </div>
                      <div className="text-slate-400 text-[11px] flex items-center gap-1.5 mt-0.5">
                        <Mail className="h-3 w-3 text-slate-400" /> {c.email}
                      </div>
                      {c.phone && (
                        <div className="text-slate-400 text-[11px] flex items-center gap-1.5 mt-0.5">
                          <Phone className="h-3 w-3 text-slate-400" /> {c.phone}
                        </div>
                      )}
                    </td>

                    <td className="p-4 max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {c.parsedSkills && c.parsedSkills.length > 0 ? (
                          c.parsedSkills.slice(0, 4).map((s) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-medium"
                            >
                              {s}
                            </span>
                          ))
                        ) : (
                          <span className="text-slate-400 italic">No skills tagged</span>
                        )}
                        {c.parsedSkills && c.parsedSkills.length > 4 && (
                          <span className="text-slate-400 text-[10px] self-center">
                            +{c.parsedSkills.length - 4} more
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-4 font-medium text-slate-600">
                      {c.experienceYears ? `~${c.experienceYears} Years` : 'Unspecified'}
                    </td>

                    <td className="p-4">
                      <div className="font-bold text-slate-800">{c.latestAssessment}</div>
                      <div className="text-slate-400 text-[11px] mt-0.5 font-medium">
                        {c.totalInvitations} Invites • {c.totalAttempts} Attempts
                      </div>
                    </td>

                    <td className="p-4">
                      {c.averageScore !== null && c.averageScore !== undefined ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#0F392B] border border-emerald-200 text-xs font-bold">
                          <Sparkles className="h-3 w-3 text-emerald-600" />
                          {c.averageScore}%
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">
                          Pending Evaluation
                        </span>
                      )}
                    </td>

                    <td className="p-4 text-right text-slate-400 text-[11px] font-medium">
                      {new Date(c.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
