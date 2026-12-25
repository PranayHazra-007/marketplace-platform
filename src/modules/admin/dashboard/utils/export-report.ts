import type { QueryClient } from '@tanstack/react-query';
import { dashboardSections, metrics } from '../constants';
import { dashboardQuery } from '../hooks/use-dashboard';
import type { DashboardRequest } from '../types';

const csvCell = (value: string | number | boolean) => {
  const text =
    typeof value === 'string' && /^[\s]*[=+\-@]/.test(value) ? "'" + value : String(value);
  return '"' + text.replaceAll('"', '""') + '"';
};

export async function downloadReport(client: QueryClient, request: DashboardRequest) {
  const results = await Promise.all(
    dashboardSections.map(async (section) => ({
      section,
      response: await client.fetchQuery(dashboardQuery(section, request)),
    })),
  );
  const rows: (string | number | boolean)[][] = [
    ['Section', 'Date', 'Entity', 'Field', 'Value', 'Range start', 'Range end'],
  ];
  function add(
    section: string,
    entity: string,
    field: string,
    value: string | number | boolean,
    date = '',
  ) {
    rows.push([section, date, entity, field, value, request.from, request.to]);
  }

  for (const { section, response } of results) {
    const { data } = response;
    if (!data) continue;
    if (!Array.isArray(data)) {
      for (const { key, label } of metrics) {
        add(section, label, 'current', data[key].value);
        add(section, label, 'previous', data[key].previous);
      }
      continue;
    }
    data.forEach((item, index) => {
      const entity =
        'id' in item
          ? item.id
          : 'name' in item
            ? item.name
            : 'title' in item
              ? item.title
              : String(index + 1);
      const date = 'date' in item ? item.date : '';
      Object.entries(item).forEach(([field, value]) => {
        if (
          field !== 'date' &&
          (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
        ) {
          add(section, entity, field, value, date);
        }
      });
    });
  }

  const content = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'commerce-dashboard-' + request.from + '_to_' + request.to + '.csv';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
