import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Panel } from '../../customers/shared/UI';
import { one, type Chart } from './charts';

/** Bar charts for overview pages. A chart with several series reads one data set per series name. */
export function ChartGrid({
  charts,
  data,
}: {
  charts: Chart[];
  data: Record<string, Record<string, number>>;
}) {
  return (
    <div className="cu-pair">
      {charts.map(({ title, series }) => {
        const sources =
          series === one ? [data[title] ?? {}] : series.map((s) => data[s.name] ?? {});
        const rows = [...new Set(sources.flatMap((c) => Object.keys(c)))].sort().map((name) => ({
          name,
          ...Object.fromEntries(
            series.map((s, i) => [s.name, Number((sources[i][name] ?? 0).toFixed(2))]),
          ),
        }));
        // Long category names only fit beside horizontal bars.
        const dated = rows.every((r) => /^\d{4}-/.test(r.name));
        const tick = { fontSize: 11, fill: 'var(--muted-foreground)' };
        const names = {
          type: 'category',
          dataKey: 'name',
          tick,
          minTickGap: dated ? 20 : 0,
          interval: dated ? 'preserveEnd' : 0,
        } as const;
        const values = {
          type: 'number',
          tick,
          tickFormatter: (v: number) => v.toLocaleString('en-IN', { notation: 'compact' }),
        } as const;
        return (
          <Panel key={title} title={title}>
            {rows.length ? (
              <ResponsiveContainer
                width="100%"
                height={dated ? 210 : Math.max(210, rows.length * 34)}
              >
                <BarChart data={rows} layout={dated ? 'horizontal' : 'vertical'}>
                  <XAxis {...(dated ? names : values)} />
                  <YAxis {...(dated ? { ...values, width: 70 } : { ...names, width: 130 })} />
                  <Tooltip
                    contentStyle={{ color: '#12213c' }}
                    formatter={(v) => Number(v).toLocaleString('en-IN')}
                  />
                  {series.length > 1 && <Legend />}
                  {series.map((s) => (
                    <Bar
                      key={s.name}
                      dataKey={s.name}
                      name={series === one ? title : s.name}
                      fill={s.color}
                      radius={dated ? [4, 4, 0, 0] : [0, 4, 4, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p>No data in this period.</p>
            )}
          </Panel>
        );
      })}
    </div>
  );
}
