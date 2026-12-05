'use client';

import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

interface Progress {
  created_at: string;
  subject: string;
  score: number;
}

interface StudentProgressChartProps {
  progress: Progress[];
  subject?: string;
}

const SUBJECT_COLORS = [
  '#FF6384',
  '#36A2EB',
  '#FFCE56',
  '#4BC0C0',
  '#9966FF',
  '#FF9F40',
];

export function StudentProgressChart({
  progress,
  subject,
}: StudentProgressChartProps) {
  const { rows, subjects } = useMemo(() => {
    const filteredProgress = subject
      ? progress.filter((p) => p.subject === subject)
      : progress;

    const subjectSet = new Set<string>();
    const byDate = new Map<string, Record<string, string | number>>();

    for (const entry of filteredProgress) {
      const date = new Date(entry.created_at).toLocaleDateString();
      subjectSet.add(entry.subject);
      const existing = byDate.get(date) ?? { date };
      existing[entry.subject] = entry.score;
      byDate.set(date, existing);
    }

    return {
      rows: Array.from(byDate.values()),
      subjects: Array.from(subjectSet),
    };
  }, [progress, subject]);

  const title = subject
    ? `Progress in ${subject}`
    : 'Progress Across All Subjects';

  return (
    <div className="w-full rounded-lg border bg-card p-6">
      <h3 className="mb-4 text-center text-sm font-semibold text-foreground">
        {title}
      </h3>
      <div className="h-[300px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 20, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tick={{ fontSize: 12 }} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
            <Tooltip />
            <Legend />
            {subjects.map((subj, idx) => (
              <Line
                key={subj}
                type="monotone"
                dataKey={subj}
                stroke={SUBJECT_COLORS[idx % SUBJECT_COLORS.length]}
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}