import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Closet, Typeface } from '@/constants/theme';

/** Navy blue first, brass second, on every portal chart. */
export const ChartColors = { blue: Closet.edge, brass: '#BF8F3E' } as const;

const tick = { fill: Closet.mutedInk, fontSize: 12, fontFamily: Typeface.body };
const margin = { top: 10, right: 12, left: 0, bottom: 4 };
const tooltip = {
  contentStyle: {
    borderRadius: 14,
    borderColor: Closet.linen,
    backgroundColor: Closet.paper,
    color: Closet.ink,
    fontFamily: Typeface.body,
    fontSize: 13,
  },
  cursor: { fill: 'rgba(216, 174, 98, 0.16)', stroke: Closet.linen },
};

type Series<Point> = { key: Extract<keyof Point, string>; name: string; color: string };

export function DayLines<Point extends { label: string }>({
  data,
  lines,
  height = 230,
}: {
  data: Point[];
  lines: Series<Point>[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={margin}>
        <CartesianGrid vertical={false} stroke={Closet.linen} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} minTickGap={40} />
        <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={36} />
        <Tooltip {...tooltip} />
        {lines.length > 1 ? <Legend iconType="plainline" wrapperStyle={{ fontSize: 13, fontFamily: Typeface.body }} /> : null}
        {lines.map((line) => (
          <Line
            key={line.key}
            type="linear"
            dataKey={line.key}
            name={line.name}
            stroke={line.color}
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 5 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function DayBars<Point extends { label: string }>({
  data,
  bar,
  height = 150,
}: {
  data: Point[];
  bar: Series<Point>;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={margin}>
        <CartesianGrid vertical={false} stroke={Closet.linen} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} minTickGap={40} />
        <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} width={36} />
        <Tooltip {...tooltip} />
        <Bar dataKey={bar.key} name={bar.name} fill={bar.color} radius={[4, 4, 0, 0]} maxBarSize={13} />
      </BarChart>
    </ResponsiveContainer>
  );
}
