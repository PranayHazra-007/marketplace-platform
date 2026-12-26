import type { z } from 'zod';
import type {
  articleStatuses,
  availabilities,
  escalationStatuses,
  priorities,
  requesterTypes,
  slaStates,
  statuses,
} from '../constants';
import type {
  agentSchema,
  articleSchema,
  attachmentSchema,
  refsSchema,
  settingsSchema,
  slaPolicySchema,
  templateSchema,
  ticketSchema,
} from '../schemas';

export type SupportTicketStatus = (typeof statuses)[number];
export type SupportTicketPriority = (typeof priorities)[number];
export type RequesterType = (typeof requesterTypes)[number];
export type SLAStatus = (typeof slaStates)[number];
export type SupportSettings = z.infer<typeof settingsSchema>;
export type SupportCategory = SupportSettings['categories'][number];
export type SupportTeam = SupportSettings['teams'][number];
export type SLAPolicy = z.infer<typeof slaPolicySchema> & { id: string };
export type EntityRefs = z.infer<typeof refsSchema>;
export type TicketInput = z.infer<typeof ticketSchema>;

export type SupportRequester = {
  id: string;
  name: string;
  type: RequesterType;
  email: string;
  phone: string;
  status: string;
};
export type TicketAttachment = z.infer<typeof attachmentSchema>;
type MessageBase = {
  id: string;
  body: string;
  author: string;
  authorType: RequesterType | 'Agent' | 'Admin';
  at: string;
  attachments: TicketAttachment[];
};
/** Visible to the requester. */
export type PublicMessage = MessageBase & { kind: 'public' };
/** Staff only. Never part of requester-visible data. */
export type InternalNote = MessageBase & { kind: 'internal' };
export type TicketMessage = PublicMessage | InternalNote;
export type TicketConversation = TicketMessage[];
export type TicketActivity = {
  id: string;
  at: string;
  by: string;
  type: string;
  previous: string;
  next: string;
  note: string;
};
export type SupportTicket = {
  id: string;
  subject: string;
  description: string;
  requesterType: RequesterType;
  requesterId: string;
  requesterName: string;
  category: string;
  subcategory: string;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  agentId: string;
  tags: string[];
  refs: EntityRefs;
  attachments: TicketAttachment[];
  messages: TicketConversation;
  activity: TicketActivity[];
  createdAt: string;
  updatedAt: string;
  firstResponseAt: string;
  resolvedAt: string;
  closedAt: string;
  resolution: string;
  archived: boolean;
  mergedInto: string;
  sla: {
    policyId: string;
    startedAt: string;
    responseDue: string;
    resolutionDue: string;
    pausedAt: string;
  };
};
export type SupportAgent = z.infer<typeof agentSchema> & {
  id: string;
  name: string;
  email: string;
};
export type AgentStats = {
  assigned: number;
  active: number;
  resolved: number;
  responseMinutes: number | null;
  resolutionMinutes: number | null;
  compliance: number | null;
  satisfaction: number | null;
  eligible: boolean;
};
export type TicketEscalation = {
  id: string;
  ticketId: string;
  reason: string;
  level: number;
  previousAgentId: string;
  agentId: string;
  dueAt: string;
  status: (typeof escalationStatuses)[number];
  resolution: string;
  createdAt: string;
  history: { at: string; by: string; event: string; note: string }[];
};
export type KnowledgeBaseArticle = z.infer<typeof articleSchema> & {
  id: string;
  status: (typeof articleStatuses)[number];
  author: string;
  createdAt: string;
  updatedAt: string;
};
export type CannedResponse = z.infer<typeof templateSchema> & { id: string; updatedAt: string };
export type CustomerSatisfaction = {
  id: string;
  ticketId: string;
  customerId: string;
  agentId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  submittedAt: string;
};
export type AvailabilityStatus = (typeof availabilities)[number];
export type SupportStore = {
  version: 1;
  seeded: boolean;
  sequence: number;
  tickets: SupportTicket[];
  agents: SupportAgent[];
  policies: SLAPolicy[];
  escalations: TicketEscalation[];
  articles: KnowledgeBaseArticle[];
  templates: CannedResponse[];
  satisfaction: CustomerSatisfaction[];
  settings: SupportSettings;
};

export type Reference = {
  id: string;
  name: string;
  customerId?: string;
  sellerId?: string;
  orderId?: string;
  path: string;
};
export type References = Record<keyof EntityRefs, Reference[]> & {
  requesters: Record<RequesterType, SupportRequester[]>;
};
export type TicketDetail = {
  ticket: SupportTicket;
  requester: SupportRequester;
  history: { id: string; subject: string; status: string; createdAt: string }[];
  slaStatus: SLAStatus;
  policy: SLAPolicy | null;
  related: { label: string; id: string; path: string }[];
  escalations: TicketEscalation[];
  satisfaction: CustomerSatisfaction | null;
};
