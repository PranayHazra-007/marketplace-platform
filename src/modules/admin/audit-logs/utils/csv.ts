import { csvCell } from '@/modules/admin/products/utils/products';
import type { AuditEvent } from '@/shared/audit/log';

export const columns = ['Event ID', 'Timestamp', 'Administrator', 'Role', 'Module', 'Category', 'Action', 'Target', 'Outcome', 'Severity', 'Description'];
export const cells = (e: AuditEvent) => [e.id, e.at, e.actor.name, e.actor.role, e.module, e.category, e.action, e.target.name, e.outcome, e.severity, e.description];
export const csvLine = (e: AuditEvent) => cells(e).map(csvCell).join(',');
