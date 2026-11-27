import React from 'react';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

interface CompetencyScoreItem {
  id?: string;
  competencyName: string;
  category: string;
  score: number;
  maxScore: number;
  performanceLevel: string;
  isSufficientEvidence: boolean;
}

interface CompetencyRadarChartProps {
  competencies: CompetencyScoreItem[];
}

export const CompetencyRadarChart: React.FC<CompetencyRadarChartProps> = ({ competencies }) => {
  // Aggregate into category scores or individual competencies (max 8 for clean radar presentation)
  const categoryMap: Record<string, { totalScore: number; count: number }> = {};

  competencies.forEach((c) => {
    const cat = c.category || 'General';
    if (!categoryMap[cat]) {
      categoryMap[cat] = { totalScore: 0, count: 0 };
    }
    categoryMap[cat].totalScore += c.score;
    categoryMap[cat].count += 1;
  });

  const chartData = Object.entries(categoryMap).map(([category, stats]) => ({
    subject: category.replace('_', ' '),
    score: Math.round(stats.totalScore / stats.count),
    fullMark: 100,
  }));

  // If fewer than 3 categories, include individual competencies to make the radar chart meaningful
  const finalData =
    chartData.length >= 3
      ? chartData
      : competencies.slice(0, 7).map((c) => ({
          subject: c.competencyName.length > 18 ? c.competencyName.slice(0, 16) + '...' : c.competencyName,
          score: Math.round((c.score / (c.maxScore || 100)) * 100),
          fullMark: 100,
        }));

  if (finalData.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-slate-500 text-xs italic">
        No competency scores available to chart.
      </div>
    );
  }

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="75%" data={finalData}>
          <PolarGrid stroke="#334155" strokeDasharray="3 3" />
          <PolarAngleAxis
            dataKey="subject"
            tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 500 }}
          />
          <PolarRadiusAxis
            angle={30}
            domain={[0, 100]}
            tick={{ fill: '#64748b', fontSize: 10 }}
            stroke="#334155"
          />
          <Radar
            name="Competency Score"
            dataKey="score"
            stroke="#06b6d4"
            fill="#06b6d4"
            fillOpacity={0.35}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#0f172a',
              borderColor: '#334155',
              borderRadius: '8px',
              fontSize: '12px',
              color: '#f8fafc',
            }}
            formatter={(value: any) => [`${value}/100`, 'Score']}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};
