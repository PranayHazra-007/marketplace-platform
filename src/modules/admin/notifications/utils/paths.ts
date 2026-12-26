/** Where a row of an analytics report opens. Grouped rows open the list that they summarise. */
export function kindPath(report: string, id: string) {
  const q = encodeURIComponent(id);
  if (report === 'Channel performance report') return 'all?channel=' + q;
  if (report === 'Recipient-type performance report') return 'all?recipientType=' + q;
  if (report === 'Failure reason breakdown') return 'delivery-logs?failure=' + q;
  if (report === 'Delivery success and failure report' || report === 'Notification volume report')
    return 'all?from=' + q + '&to=' + q;
  return 'all';
}
