import type {
  CompareMode,
  ExportFormat,
  FilterKey,
  Grouping,
  Preset,
  ReportKind,
  visualizations,
} from '../constants';

export type DateRange = { from: string; to: string };
export type ComparisonPeriod = { mode: CompareMode; from?: string; to?: string };
export type ReportParams = {
  preset: Preset;
  range: DateRange;
  compare: ComparisonPeriod;
  grouping: Grouping;
  filters: Partial<Record<FilterKey, string>>;
};
export type Unit =
  'currency' | 'count' | 'percent' | 'days' | 'hours' | 'minutes' | 'number' | 'rating';
export type Cell = string | number | null;
export type DataRow = Record<string, Cell>;
export type Predicate = (r: DataRow) => boolean;
export type Agg =
  | { kind: 'sum' | 'avg' | 'min' | 'max'; field: string; where?: Predicate }
  | { kind: 'count'; where?: Predicate }
  | { kind: 'distinct'; field: string; where?: Predicate }
  | { kind: 'ratio'; num: Agg; den: Agg; scale?: number }
  | { kind: 'sub'; a: Agg; b: Agg }
  | { kind: 'wavg'; field: string; weight: string; where?: Predicate };
export type MetricDefinition = {
  id: string;
  label: string;
  description: string;
  /** The formula in plain words. Shown in the information tooltip. */
  formula: string;
  unit: Unit;
  agg: Agg;
  /** Fields that must exist in the source records. A metric without them is unavailable. */
  required?: string[];
  /** Higher is better. Used to colour a change. Omit when neither direction is better. */
  good?: 'up' | 'down';
  decimals?: number;
};
export type DimensionDefinition = { id: string; label: string; kind: 'text' | 'date' | 'number' };
export type DatasetId =
  | 'sales'
  | 'customers'
  | 'sellers'
  | 'products'
  | 'inventory'
  | 'movements'
  | 'warehouses'
  | 'payments'
  | 'transactions'
  | 'shipments'
  | 'returns'
  | 'marketing'
  | 'support'
  | 'notifications';
export type MetricValue = {
  id: string;
  label: string;
  description: string;
  formula: string;
  unit: Unit;
  value: number | null;
  previous: number | null;
  /** Percent change against the comparison period. Null when it cannot be worked out. */
  change: number | null;
  good?: 'up' | 'down';
  /** The share of source records that carry the needed fields, from 0 to 1. */
  coverage: number;
  note: string;
  decimals: number;
};
export type ChartType =
  'line' | 'area' | 'bar' | 'hbar' | 'stacked' | 'pie' | 'donut' | 'compare' | 'heatmap';
export type ChartSeries = { key: string; label: string; unit: Unit };
export type ChartSpec = {
  id: string;
  title: string;
  type: ChartType;
  description: string;
  series: ChartSeries[];
  data: Record<string, string | number | null>[];
  /** The first column, when the chart is grouped by date. */
  dated: boolean;
};
export type Column = { key: string; label: string; unit?: Unit; link?: boolean; info?: string };
export type TableSpec = {
  id: string;
  title: string;
  columns: Column[];
  rows: DataRow[];
  /** Where a row opens, for example an existing details page. */
  linkKey?: string;
  note?: string;
};
export type ReportResult = {
  kind: string;
  title: string;
  description: string;
  params: ReportParams;
  generatedAt: string;
  metrics: MetricValue[];
  charts: ChartSpec[];
  tables: TableSpec[];
  /** What the data cannot support, in plain words. */
  notes: string[];
  /** Number of source records in the period. */
  records: number;
  filtersAvailable: FilterKey[];
  options: Partial<Record<FilterKey, string[]>>;
  simulated: string;
};
export type ChartOptions = Pick<ChartSpec, 'type'>;
export type CustomCondition = {
  field: string;
  op: 'eq' | 'ne' | 'contains' | 'gt' | 'lt' | 'between' | 'in';
  value: string;
  value2?: string;
};
export type CustomReportConfig = {
  dataset: DatasetId;
  dimensions: string[];
  metrics: string[];
  filters: CustomCondition[];
  visualization: (typeof visualizations)[number];
  grouping: Grouping;
  sort: { key: string; dir: 'asc' | 'desc' };
  limit: number;
  columns: string[];
  preset: Preset;
  from: string;
  to: string;
};
export type SavedReport = {
  id: string;
  name: string;
  description: string;
  type: 'Standard' | 'Custom';
  kind: ReportKind | 'custom';
  dataset: string;
  /** Standard reports keep their filters. Custom reports keep the builder settings. */
  params: Pick<ReportParams, 'preset' | 'range' | 'compare' | 'grouping' | 'filters'> | null;
  config: CustomReportConfig | null;
  favorite: boolean;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastRunAt: string;
};
export type ReportSchedule = {
  id: string;
  name: string;
  reportId: string;
  format: ExportFormat;
  frequency: 'One-time' | 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
  /** Local date and time in `zone`, as the form shows them. */
  date: string;
  time: string;
  zone: string;
  period: Preset;
  recipients: string[];
  active: boolean;
  /** The next run, in UTC. Empty when the schedule has ended. */
  nextRunAt: string;
  lastRunKey: string;
  createdAt: string;
  updatedAt: string;
  runs: ReportRun[];
};
export type ReportRun = {
  id: string;
  key: string;
  at: string;
  status: 'Completed' | 'Failed';
  records: number;
  exportId: string;
  note: string;
  manual: boolean;
};
export type ReportExport = {
  id: string;
  reportId: string;
  reportName: string;
  reportType: string;
  format: ExportFormat;
  records: number;
  size: number;
  generatedBy: string;
  generatedAt: string;
  status: 'Pending' | 'Generating' | 'Completed' | 'Failed' | 'Expired';
  /** Reference of the stored file. Empty when the file was not kept. */
  artifact: string;
  fileName: string;
  error: string;
  params: string;
  scheduleId: string;
};
export type AnalyticsStore = {
  version: 1;
  sequence: number;
  saved: SavedReport[];
  schedules: ReportSchedule[];
  exports: ReportExport[];
  activity: { id: string; at: string; type: string; description: string; reference: string }[];
};
