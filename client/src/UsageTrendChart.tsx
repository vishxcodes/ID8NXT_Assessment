import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type DailyPoint = { date: string; requests: number; errors: number; errorRate: number };

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const number = new Intl.NumberFormat('en-US');

export default function UsageTrendChart({ data }: { data: DailyPoint[] }) {
  return <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 12, right: 4, left: 4, bottom: 0 }}>
    <defs><linearGradient id="requestsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5575ed" stopOpacity={0.19} /><stop offset="100%" stopColor="#5575ed" stopOpacity={0.015} /></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="#edf0f5" />
    <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} tick={{ fill: '#98a1b2', fontSize: 11 }} minTickGap={28} dy={10} />
    <YAxis yAxisId="requests" tickFormatter={(value: number) => `${Math.round(value / 1000)}k`} tickLine={false} axisLine={false} tick={{ fill: '#98a1b2', fontSize: 11 }} width={38} />
    <YAxis yAxisId="rate" orientation="right" tickFormatter={(value: number) => `${value.toFixed(1)}%`} tickLine={false} axisLine={false} tick={{ fill: '#98a1b2', fontSize: 11 }} width={37} />
    <Tooltip labelFormatter={(value) => shortDate(String(value))} formatter={(value, name) => name === 'errorRate' ? [`${Number(value).toFixed(2)}%`, 'Error rate'] : [number.format(Number(value)), 'Requests']} contentStyle={{ border: '1px solid #e7eaf0', borderRadius: 10, boxShadow: '0 8px 24px #1b2a4a14', fontSize: 12 }} />
    <Area yAxisId="requests" type="monotone" dataKey="requests" stroke="#5575ed" strokeWidth={2.5} fill="url(#requestsFill)" activeDot={{ r: 4, strokeWidth: 0 }} />
    <Line yAxisId="rate" type="monotone" dataKey="errorRate" stroke="#e9a441" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
  </AreaChart></ResponsiveContainer></div>;
}
