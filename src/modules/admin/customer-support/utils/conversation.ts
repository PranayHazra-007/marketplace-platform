import type {
  KnowledgeBaseArticle,
  PublicMessage,
  SupportTicket,
  TicketConversation,
} from '../types';

/** Contract for the future seller, delivery and customer interfaces: staff notes are removed. */
export const publicConversation = (messages: TicketConversation) =>
  messages.filter((m): m is PublicMessage => m.kind === 'public');
export const publicArticles = (articles: KnowledgeBaseArticle[]) =>
  articles.filter((a) => a.status === 'Published' && a.visibility === 'Public');

export const fillTemplate = (body: string, t: SupportTicket, agentName: string) => {
  const values: Record<string, string> = {
    customerName: t.requesterName,
    ticketId: t.id,
    orderId: t.refs.orderId || 'not linked',
    agentName,
  };
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) => values[key] ?? match);
};
