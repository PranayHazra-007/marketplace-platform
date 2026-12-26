import { priorities } from '@/modules/admin/customer-support/constants';
import { defaultSettings } from '@/modules/admin/customer-support/constants/defaults';
import type {
  SLAPolicy,
  SupportStore,
  SupportTicket,
  SupportTicketStatus,
  TicketMessage,
} from '@/modules/admin/customer-support/types';
import { deadlines, policyFor } from '@/modules/admin/customer-support/utils/sla';
import { references } from './support-refs';

const HOUR = 3_600_000;

const policy = (
  priority: SLAPolicy['priority'],
  responseMinutes: number,
  resolutionMinutes: number,
  businessHours: boolean,
  escalateLevel: number,
  categoryName = '',
): SLAPolicy => ({
  id: 'sla-' + priority.toLowerCase() + (categoryName ? '-payment' : ''),
  name: priority + (categoryName ? ' payment' : '') + ' SLA',
  priority,
  category: categoryName,
  responseMinutes,
  resolutionMinutes,
  businessHours,
  pauseOn: ['Awaiting Customer Response', 'Awaiting Seller Response'],
  warnPercent: 75,
  autoEscalate: priority === 'Urgent' || priority === 'Critical' || priority === 'High',
  escalateLevel,
  active: true,
});

const names = [
  'Asha Verma',
  'Vikram Nair',
  'Neha Kapoor',
  'Arjun Das',
  'Sana Sheikh',
  'Rahul Iyer',
  'Priya Menon',
  'Karan Bose',
  'Divya Rao',
];
const pick = <T>(list: T[], i: number) => list[i % list.length];

const subjects: Record<string, string> = {
  'Customer Complaint': 'Complaint about',
  'Seller Dispute': 'Dispute raised on',
  'Order Issue': 'Help needed with',
  'Payment Issue': 'Payment concern:',
  'Return & Refund': 'Return follow-up:',
  'Account & Registration': 'Account help:',
  'General Enquiry': 'Enquiry:',
};

export function seedSupport(adminEmail: string): SupportStore {
  const settings = structuredClone(defaultSettings);
  const refs = references();
  const nowMs = Date.now();
  const iso = (ms: number) => new Date(Math.min(ms, nowMs)).toISOString();
  const policies = [
    policy('Low', 480, 4320, true, 2),
    policy('Medium', 240, 2880, true, 2),
    policy('High', 120, 1440, true, 2),
    policy('Urgent', 60, 480, false, 3),
    policy('Critical', 30, 240, false, 4),
    policy('High', 60, 720, false, 3, 'Payment Issue'),
    policy('Medium', 180, 2160, true, 2, 'Payment Issue'),
  ];
  const agents: SupportStore['agents'] = [
    {
      id: 'sup-admin',
      name: 'Super Admin',
      email: adminEmail,
      teamId: 'team-trust',
      level: 4,
      availability: 'Available',
      assignable: true,
      capacity: 30,
    },
    ...names.map((name, i) => ({
      id: 'sup-' + String(i + 1).padStart(2, '0'),
      name,
      email: name.split(' ')[0].toLowerCase() + '@support.example.test',
      teamId: settings.teams[i % 5].id,
      level: i === 4 || i === 8 ? 3 : i < 4 ? 1 : 2,
      availability: (i === 7 ? 'Away' : i === 6 ? 'Busy' : 'Available') as 'Available',
      assignable: true,
      capacity: 25,
    })),
  ];

  const flow: SupportTicketStatus[] = [
    'Open',
    'Assigned',
    'In Progress',
    'Resolved',
    'Closed',
    'Resolved',
    'Awaiting Customer Response',
    'Closed',
    'Awaiting Seller Response',
    'In Progress',
    'Resolved',
    'Reopened',
    'Closed',
    'Cancelled',
  ];
  const tickets: SupportTicket[] = [];
  const satisfaction: SupportStore['satisfaction'] = [];
  for (let i = 0; i < 112; i++) {
    const cat = settings.categories[i % settings.categories.length];
    const status = pick(flow, i + Math.floor(i / 14));
    const priority = pick([...priorities], i * 3 + Math.floor(i / 7));
    const done = ['Resolved', 'Closed', 'Cancelled'].includes(status);
    // Unfinished tickets are recent, finished ones spread over three months.
    const age = done ? 30 + ((i * 53) % 2100) : 1 + ((i * 7) % 120);
    const created = nowMs - age * HOUR;
    const requesterType =
      cat.queue === 'dispute' ? 'Seller' : i % 29 === 5 ? 'Delivery Agent' : 'Customer';
    const orders = refs.orderId;
    const linked =
      cat.queue === 'payment' && refs.paymentId.length
        ? pick(refs.paymentId, i)
        : cat.queue === 'refund' && refs.returnId.length
          ? pick(refs.returnId, i)
          : undefined;
    const order = linked
      ? orders.find((o) => o.id === linked.orderId)
      : cat.queue === 'general'
        ? undefined
        : requesterType === 'Seller'
          ? pick(
              orders.filter((o) => o.sellerId),
              i * 11,
            )
          : pick(orders, i * 37);
    const people = refs.requesters[requesterType];
    const person =
      (requesterType === 'Customer' && people.find((p) => p.id === order?.customerId)) ||
      (requesterType === 'Seller' && people.find((p) => p.id === order?.sellerId)) ||
      pick(people, i * 13);
    const issue = pick(cat.subcategories, Math.floor(i / 7));
    const agent = status === 'Open' ? undefined : agents[(i * 3) % agents.length];
    const startedAt = iso(created);
    const sla = deadlines(policyFor(policies, priority, cat.name), startedAt, settings);
    const responded = agent && status !== 'Assigned';
    const firstResponseAt = responded ? iso(created + (0.2 + (i % 5) * 0.6) * HOUR) : '';
    const resolvedAt = done ? iso(created + (2 + ((i * 5) % 40)) * HOUR) : '';
    const paused = status.startsWith('Awaiting') && firstResponseAt;
    const messages: TicketMessage[] = [
      {
        id: 'm1',
        kind: 'public',
        author: person.name,
        authorType: requesterType,
        at: startedAt,
        body: `I need help with ${issue.toLowerCase()}${order ? ' on order ' + order.id : ''}.`,
        attachments: [],
      },
    ];
    if (firstResponseAt)
      messages.push({
        id: 'm2',
        kind: 'public',
        author: agent!.name,
        authorType: 'Agent',
        at: firstResponseAt,
        body: 'Thank you for reporting this. We are checking the records and will update you.',
        attachments: [],
      });
    if (responded && i % 3 === 0)
      messages.push({
        id: 'm3',
        kind: 'internal',
        author: agent!.name,
        authorType: 'Agent',
        at: firstResponseAt,
        body: 'Verified the linked records. Follow up with the responsible team.',
        attachments: [],
      });
    const id = 'TKT-' + String(i + 1).padStart(6, '0');
    const act = (at: string, by: string, type: string, previous: string, next: string) => ({
      id: id + '-' + type + at,
      at,
      by,
      type,
      previous,
      next,
      note: '',
    });
    tickets.push({
      id,
      subject: `${subjects[cat.name]} ${issue.toLowerCase()}`,
      description: messages[0].body,
      requesterType,
      requesterId: person.id,
      requesterName: person.name,
      category: cat.name,
      subcategory: issue,
      priority,
      status,
      agentId: agent?.id ?? '',
      tags: i % 4 === 0 ? ['follow-up'] : [],
      refs: {
        orderId: order?.id ?? '',
        paymentId: cat.queue === 'payment' ? (linked?.id ?? '') : '',
        shipmentId:
          cat.queue === 'order'
            ? (refs.shipmentId.find((s) => s.orderId === order?.id)?.id ?? '')
            : '',
        returnId: cat.queue === 'refund' ? (linked?.id ?? '') : '',
        refundId:
          cat.queue === 'refund'
            ? (refs.refundId.find((r) => r.orderId === order?.id)?.id ?? '')
            : '',
        disputeId:
          cat.queue === 'dispute'
            ? (refs.disputeId.find((d) => d.sellerId === person.id)?.id ?? '')
            : '',
      },
      attachments: [],
      messages,
      activity: [
        act(startedAt, 'Demo', 'Created', '', 'Open'),
        ...(agent ? [act(startedAt, 'Demo', 'Assigned', 'Unassigned', agent.name)] : []),
        ...(status !== 'Open'
          ? [act(resolvedAt || firstResponseAt || startedAt, 'Demo', 'Status', 'Open', status)]
          : []),
      ],
      createdAt: startedAt,
      updatedAt: resolvedAt || firstResponseAt || startedAt,
      firstResponseAt,
      resolvedAt: status === 'Cancelled' ? '' : resolvedAt,
      closedAt: status === 'Closed' ? resolvedAt : '',
      resolution:
        status === 'Cancelled'
          ? 'Raised by mistake.'
          : done
            ? 'Issue explained and follow-up completed.'
            : '',
      archived: false,
      mergedInto: '',
      sla: { ...sla, pausedAt: paused ? firstResponseAt : '' },
    });
    if ((status === 'Resolved' || status === 'Closed') && i % 4 !== 1 && agent)
      satisfaction.push({
        id: 'CSAT-' + String(satisfaction.length + 1).padStart(4, '0'),
        ticketId: id,
        customerId: person.id,
        agentId: agent.id,
        rating: pick([5, 4, 5, 3, 4, 2, 5, 1], i) as 5,
        comment: pick(
          ['Quick and clear help.', 'Solved my problem.', 'Took longer than expected.', ''],
          i,
        ),
        submittedAt: iso(new Date(resolvedAt).getTime() + 2 * HOUR),
      });
  }

  const escalations = tickets
    .filter((t) => t.agentId)
    .filter((_, i) => i % 5 === 0)
    .slice(0, 15)
    .map((t, i) => {
      const level = 2 + (i % 3);
      const target = agents.find((a) => a.level >= level && a.id !== t.agentId)!;
      const done = ['Resolved', 'Closed', 'Cancelled'].includes(t.status);
      const id = 'ESC-' + String(i + 1).padStart(4, '0');
      const previousAgentId = t.agentId;
      if (!done) t.agentId = target.id;
      t.activity.push({
        id: id + '-log',
        at: t.updatedAt,
        by: 'Demo',
        type: 'Escalated',
        previous: '',
        next: id + ' level ' + level,
        note: 'Needs senior review.',
      });
      return {
        id,
        ticketId: t.id,
        reason: 'Needs senior review.',
        level,
        previousAgentId,
        agentId: target.id,
        dueAt: new Date(new Date(t.updatedAt).getTime() + 24 * HOUR).toISOString(),
        status: (done ? 'Resolved' : i % 2 ? 'Acknowledged' : 'Active') as 'Active',
        resolution: done ? 'Closed with the ticket.' : '',
        createdAt: t.updatedAt,
        history: [
          { at: t.updatedAt, by: 'Demo', event: 'Escalated', note: 'Needs senior review.' },
        ],
      };
    });

  const topics = [
    ['General FAQs', 'How marketplace support works', 'Support working hours'],
    ['Account and Registration', 'Creating an account', 'Resetting your password'],
    ['Orders', 'Tracking an order', 'Cancelling an order', 'Handling split orders'],
    [
      'Payments',
      'Why a payment failed',
      'Money deducted without an order',
      'Checking duplicate charges',
    ],
    ['Shipping and Delivery', 'Delivery timelines', 'What to do after a failed delivery'],
    ['Returns and Refunds', 'Requesting a return', 'Refund timelines', 'Reviewing partial refunds'],
    ['Seller Support', 'Seller onboarding checklist', 'Understanding commissions'],
    [
      'Marketplace Policies',
      'Prohibited items',
      'Dispute decision guidelines',
      'Review conduct rules',
    ],
  ];
  const internal = /^(Handling|Checking|Reviewing|Dispute)/;
  const articles = topics.flatMap(([categoryName, ...titles]) =>
    titles.map((title) => ({ categoryName, title })),
  );

  const replies = [
    'Greeting',
    'Request for details',
    'Order delay',
    'Refund in progress',
    'Payment check',
    'Return pickup',
    'Escalation notice',
    'Resolution confirmation',
    'Closing message',
    'Seller follow-up',
    'Missing item',
    'Damaged item',
    'Account help',
    'Delivery attempt',
    'Feedback request',
  ];
  const templates = replies.map((name, i) => ({
    id: 'tpl-' + (i + 1),
    name,
    category: '',
    subject: name + ' for {{ticketId}}',
    body: `Hello {{customerName}},\n\nThis is about your request {{ticketId}} (order {{orderId}}): ${name.toLowerCase()}.\n\nRegards,\n{{agentName}}`,
    visibility: 'Shared' as const,
    active: true,
    updatedAt: iso(nowMs),
  }));

  return {
    version: 1,
    seeded: true,
    sequence: tickets.length,
    tickets,
    agents,
    policies,
    escalations,
    articles: articles.map((a, i) => ({
      id: 'KB-' + String(i + 1).padStart(4, '0'),
      title: a.title,
      slug: a.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      category: a.categoryName as 'Orders',
      content: `${a.title}.\n\nCheck the linked order and account details first. Follow the marketplace policy and record every step on the support ticket.`,
      tags: [a.categoryName.split(' ')[0].toLowerCase()],
      visibility: internal.test(a.title) ? ('Internal' as const) : ('Public' as const),
      status: (i % 7 === 6 ? 'Draft' : 'Published') as 'Published',
      author: 'Super Admin',
      createdAt: iso(nowMs - (60 - i) * 24 * HOUR),
      updatedAt: iso(nowMs - (20 - i) * 24 * HOUR),
    })),
    templates,
    satisfaction,
    settings,
  };
}
