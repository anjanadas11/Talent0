import React, { useEffect, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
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

export const Candidates: React.FC = () => {
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fetchCandidates = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await candidateApi.list({ search: search || undefined });
      setCandidates(res.data.data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load candidates';
      setError(msg);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            Candidate Intelligence Roster
            <Badge variant="blue">{candidates.length} Registered</Badge>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Track candidate invites, assessment attempts, parsed skills, and evaluation scores.
          </p>
        </div>
      </div>

      {/* Search and Filters */}
      <Card className="p-4">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-md">
          <Input
            placeholder="Search by candidate name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="py-2"
          />
          <Button type="submit" variant="secondary" size="md">
            <Search className="h-4 w-4" />
          </Button>
        </form>
      </Card>

      {/* Candidates Table */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-20 space-y-3">
          <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />
          <p className="text-sm text-slate-400">Loading candidates from PostgreSQL...</p>
        </div>
      ) : error ? (
        <Card className="p-8 text-center text-red-400">
          <AlertCircle className="h-8 w-8 mx-auto mb-2" />
          <p>{error}</p>
          <Button onClick={fetchCandidates} variant="outline" size="sm" className="mt-4">
            Retry
          </Button>
        </Card>
      ) : candidates.length === 0 ? (
        <Card className="p-12 text-center space-y-3">
          <Users className="h-8 w-8 mx-auto text-slate-500" />
          <h3 className="text-base font-semibold text-slate-200">No candidates found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Candidates will automatically appear here once invited to an assessment or when a resume is uploaded.
          </p>
        </Card>
      ) : (
        <Card className="p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-slate-400 border-b border-slate-800 uppercase text-[10px]">
                <tr>
                  <th className="p-3.5">Candidate Profile</th>
                  <th className="p-3.5">Identified Skills</th>
                  <th className="p-3.5">Experience</th>
                  <th className="p-3.5">Assessment Activity</th>
                  <th className="p-3.5">Avg Score</th>
                  <th className="p-3.5 text-right">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {candidates.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-200 text-sm">
                        {c.firstName} {c.lastName}
                      </div>
                      <div className="text-slate-400 text-[11px] flex items-center gap-1.5 mt-0.5">
                        <Mail className="h-3 w-3" /> {c.email}
                      </div>
                      {c.phone && (
                        <div className="text-slate-400 text-[11px] flex items-center gap-1.5 mt-0.5">
                          <Phone className="h-3 w-3" /> {c.phone}
                        </div>
                      )}
                    </td>

                    <td className="p-3.5 max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {c.parsedSkills && c.parsedSkills.length > 0 ? (
                          c.parsedSkills.slice(0, 4).map((s) => (
                            <span
                              key={s}
                              className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20 text-[10px]"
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

                    <td className="p-3.5 font-medium text-slate-300">
                      {c.experienceYears ? `~${c.experienceYears} Years` : 'Unspecified'}
                    </td>

                    <td className="p-3.5">
                      <div className="font-medium text-slate-200">{c.latestAssessment}</div>
                      <div className="text-slate-400 text-[11px] mt-0.5">
                        {c.totalInvitations} Invites • {c.totalAttempts} Attempts
                      </div>
                    </td>

                    <td className="p-3.5">
                      {c.averageScore !== null && c.averageScore !== undefined ? (
                        <span className="font-bold text-emerald-400 text-sm">
                          {c.averageScore}%
                        </span>
                      ) : (
                        <Badge variant="amber">Pending Evaluation</Badge>
                      )}
                    </td>

                    <td className="p-3.5 text-right text-slate-400 text-[11px]">
                      {new Date(c.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
