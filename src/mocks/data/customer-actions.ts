import { todayKey, shiftDay, isValidRange } from '@/modules/admin/dashboard/utils/dates';
import {
  capabilities,
  groupSchema,
  segmentSchema,
  profileSchema,
  addressSchema,
  settingsSchema,
  tierSchema,
  transitions,
  walletTypes,
  rewardTypes,
  type Command,
  type Customer,
  type Entry,
  type Person,
  type Restriction,
  type State,
} from '@/modules/admin/customers/shared/domain';
import { customerData, saveCustomers, expiring } from './customers';
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
const uid = () => crypto.randomUUID();
const by = 'Super Admin';
function validateGroups(s: State, ids: string[], old: string[] = []) {
  check(ids.length === new Set(ids).size, 'Duplicate membership');
  check(
    s.settings.multipleGroups || ids.length <= 1 || ids.every((id) => old.includes(id)),
    'Only one group is allowed',
  );
  check(
    ids.every((id) => s.groups.some((g) => g.id === id && (g.active || old.includes(id)))),
    'Choose an active group',
  );
}
export function validateSegment(s: State, input: unknown) {
  const result = segmentSchema.parse(input);
  for (const r of result.rules) {
    if (r.field === 'status') check(Object.hasOwn(transitions, r.value), 'Unknown account status');
    if (r.field === 'emailCheck' || r.field === 'phoneCheck')
      check(['Verified', 'Unverified', 'Pending'].includes(r.value), 'Unknown verification status');
    if (r.field === 'returnRate') check(+r.value <= 100, 'Return rate must be 0 to 100');
    if (r.field === 'groups')
      check(
        s.groups.some((g) => g.id === r.value),
        'Unknown group',
      );
    if (r.field === 'tier')
      check(
        s.tiers.some((t) => t.id === r.value),
        'Unknown tier',
      );
  }
  return result;
}
function adjustment(
  s: State,
  p: Person,
  input: Extract<Command, { action: 'adjust' }>['data'],
): Entry {
  const config = s.settings,
    wallet = input.ledger === 'Wallet';
  check(wallet ? config.wallet : input.ledger === 'Rewards' && config.rewards, 'Program disabled');
  const entries = s.entries.filter((e) => e.customerId === p.id && e.ledger === input.ledger);
  const original = entries.find((e) => e.id === input.reverse);
  const reference = input.reference.trim();
  check(reference && input.reason.trim(), 'Reference and reason are required');
  check(
    !s.entries.some(
      (e) => e.ledger === input.ledger && e.reference.toLowerCase() === reference.toLowerCase(),
    ),
    'Transaction already posted',
  );
  const before = entries.reduce((a, e) => a + e.amount, 0);
  let amount = input.amount,
    expires = input.expires;
  if (input.reverse) {
    check(
      original && !original.reverse && !entries.some((e) => e.reverse === original.id),
      'Transaction cannot be reversed again',
    );
    amount = -original.amount;
    expires = '';
  } else {
    check((wallet ? walletTypes : rewardTypes).includes(input.type), 'Unknown transaction type');
    check(
      Number.isSafeInteger(amount) && amount > 0,
      'Enter a positive amount in minor units or whole points',
    );
    if (wallet) {
      if (input.type.startsWith('Manual')) check(config.manual, 'Manual adjustments disabled');
      if (input.type === 'Promotional credit')
        check(config.promotions, 'Promotional credits disabled');
      if (input.type === 'Mock refund credit') check(config.refunds, 'Refund credits disabled');
      expires = '';
    } else {
      if (input.type === 'Mock purchase reward') {
        const order = customerData()
          .byId.get(p.id)
          ?.find((o) => o.id === reference && o.status === 'Delivered');
        check(order, 'Use a delivered order reference for this customer');
        amount = Math.floor(
          (order.total / 100) *
            config.pointsPer100 *
            (s.tiers.find((t) => t.id === p.tier)?.multiplier ?? 1),
        );
        check(amount > 0, 'This order earns no points');
      }
      if (input.type === 'Redemption')
        check(
          amount >= config.minRedemption && p.status === 'Active',
          'Check account and minimum redemption',
        );
      if (input.type === 'Expired points')
        check(
          amount <=
            expiring(entries)
              .filter((l) => l.expires <= todayKey())
              .reduce((n, l) => n + l.amount, 0),
          'Amount exceeds expired points',
        );
      if (!expires && config.expiryDays) expires = shiftDay(todayKey(), config.expiryDays);
      check(!expires || isValidRange({ from: todayKey(), to: expires }), 'Invalid expiry date');
    }
    if (/debit|Redemption|Expired|Expiry/.test(input.type)) {
      amount = -amount;
      expires = '';
    }
    if (input.type.startsWith('Promotional'))
      check(!s.restrictions[p.id]?.capabilities.includes('Promotions'), 'Promotions restricted');
  }
  if (!wallet && amount < 0 && p.status === 'Closed')
    throw Error('Closed accounts cannot spend points');
  if (wallet && amount < 0)
    check(
      !p.frozen &&
        p.status !== 'Closed' &&
        !s.restrictions[p.id]?.capabilities.includes('Wallet spending') &&
        !(config.freezeOnRestriction && ['Blocked', 'Suspended'].includes(p.status)),
      'Wallet spending is restricted',
    );
  check(
    Number.isSafeInteger(before + amount) && before + amount >= 0,
    'Insufficient balance or amount too large',
  );
  return {
    ...input,
    referenceType: original
      ? 'Correction'
      : input.type === 'Mock purchase reward'
        ? 'Order'
        : 'Adjustment',
    referenceId: original?.id ?? reference,
    reference,
    type: original ? 'Corrective reversal' : input.type,
    amount,
    expires,
    id: uid(),
    customerId: p.id,
    walletId: 'wallet-' + p.id,
    date: new Date().toISOString(),
    by,
    before,
    after: before + amount,
    status: 'Posted',
  };
}
export function commit(cmd: Command, by = 'Super Admin') {
  const db = customerData(),
    s = structuredClone(db.state),
    config = s.settings,
    now = new Date().toISOString(),
    today = todayKey();
  function get(id: string) {
    const p = db.people.get(id);
    check(p, 'Customer not found');
    return p;
  }
  function edit(id: string) {
    const c =
      db.customers.has(id) || Object.hasOwn(s.customers, id)
        ? (s.customers[id] ?? db.customers.get(id))
        : undefined;
    check(c, 'Unknown customer');
    return (s.customers[id] = { ...c, lastActivity: now, updatedAt: now });
  }
  function log(
    id: string,
    event: string,
    description: string,
    reference = '',
    before = '',
    after = '',
  ) {
    edit(id);
    s.events.unshift({
      id: uid(),
      customerId: id,
      date: now,
      event,
      description,
      reference,
      before,
      after,
      by,
      source: by === 'Customer' ? 'Website' : 'Admin demo',
    });
  }
  function membership(c: Customer, groups: string[]) {
    validateGroups(s, groups, c.groups);
    for (const id of new Set([...groups, ...c.groups])) {
      if (c.groups.includes(id) !== groups.includes(id))
        log(
          c.id,
          groups.includes(id) ? 'Group assigned' : 'Group removed',
          s.groups.find((g) => g.id === id)!.name,
          id,
          c.groups.join(),
          groups.join(),
        );
    }
    s.customers[c.id].groups = groups;
  }
  function status(id: string, r: Restriction) {
    const c = edit(id),
      from = c.status,
      to = r.status;
    check(transitions[from].includes(to), 'Invalid account transition');
    const restricted = to === 'Blocked' || to === 'Suspended',
      restore = to === 'Active' && from !== 'Inactive';
    if (restricted) check(config.restrictions, 'Restrictions disabled');
    if (to === 'Closed') check(config.closure, 'Closure disabled');
    if (restricted || restore || to === 'Closed') check(r.reason.trim(), 'Reason required');
    check(
      isValidRange({ from: r.effective, to: today }) &&
        (!r.review || isValidRange({ from: r.effective, to: r.review })),
      'Check effective and review dates',
    );
    if (restricted)
      check(
        r.capabilities.length && r.capabilities.every((x) => capabilities.some((v) => v === x)),
        'Select affected capabilities',
      );
    if (restricted || to === 'Closed') s.restrictions[id] = r;
    else delete s.restrictions[id];
    c.status = to;
    if (to === 'Closed') c.closedAt = now;
    log(
      id,
      'Account ' + (restore ? 'reinstated' : to.toLowerCase()),
      r.reason,
      id,
      from,
      JSON.stringify(r),
    );
  }
  function address(input: unknown) {
    const a = addressSchema.parse(input),
      c = edit(a.customerId),
      old = s.addresses.find((x) => x.id === a.id);
    check(
      c.status !== 'Closed' && (!a.id || old?.customerId === c.id),
      'Invalid address owner or closed account',
    );
    const others = s.addresses.filter((x) => x.customerId === c.id && x.id !== a.id);
    check(
      !a.active || old?.active || others.filter((x) => x.active).length < config.maxAddresses,
      'Saved address limit reached',
    );
    for (const x of others) {
      if ((a.defaultShipping && x.defaultShipping) || (a.defaultBilling && x.defaultBilling))
        x.updatedAt = now;
      if (a.defaultShipping) x.defaultShipping = false;
      if (a.defaultBilling) x.defaultBilling = false;
    }
    const id = a.id || uid();
    s.addresses = s.addresses
      .filter((x) => x.id !== id)
      .concat({ ...a, id, createdAt: old?.createdAt ?? now, updatedAt: now });
    log(c.id, old ? 'Address updated' : 'Address added', a.label, id, old?.label, a.label);
    return id;
  }
  let result = '';
  switch (cmd.action) {
    case 'profile': {
      const p = profileSchema.parse(cmd.data),
        old = cmd.id ? db.customers.get(cmd.id) : undefined;
      check(
        cmd.id
          ? old &&
              old.status !== 'Closed' &&
              config.updates &&
              !s.restrictions[cmd.id]?.capabilities.includes('Profile changes')
          : config.registration,
        'Registration or profile editing unavailable',
      );
      check(!config.requireBirth || p.birth, 'Date of birth required');
      check(!config.requireGender || p.gender, 'Gender required');
      check(
        p.source === old?.source ||
          config.sources
            .split(',')
            .map((v) => v.trim())
            .includes(p.source),
        'Unsupported registration source',
      );
      check(
        !db.all.some((x) => x.id !== cmd.id && x.email.toLowerCase() === p.email.toLowerCase()),
        'Email already in use',
      );
      check(
        old ? p.status === old.status : ['Active', 'Inactive'].includes(p.status),
        'Use the account status workflow',
      );
      validateGroups(s, p.groups, old?.groups);
      const id = cmd.id || uid();
      const c: Customer = old
        ? { ...old, ...p, groups: old.groups }
        : {
            ...p,
            id,
            groups: [],
            code: 'CUS-' + id,
            registered: today,
            createdAt: now,
            updatedAt: now,
            createdBy: by,
            lastActivity: now,
            lastLogin: '',
            closedAt: '',
            unknown: false,
            frozen: false,
          };
      check(!db.all.some((x) => x.id !== id && x.code === c.code), 'Duplicate customer code');
      s.customers[id] = c;
      log(
        id,
        old ? 'Profile updated' : 'Customer registered',
        p.firstName + ' ' + p.lastName,
        id,
        old?.email,
        p.email,
      );
      membership(c, p.groups);
      for (const k of [
        'emailCheck',
        'phoneCheck',
        'channel',
        'sms',
        'emailAlerts',
        'marketing',
        'consent',
      ] as const)
        if (old && old[k] !== p[k])
          log(
            id,
            k.endsWith('Check')
              ? k.slice(0, -5) + ' verification updated'
              : 'Communication preference updated',
            k,
            id,
            String(old[k]),
            String(p[k]),
          );
      if (cmd.address) address({ ...cmd.address, customerId: id });
      result = id;
      break;
    }
    case 'address':
      result = address(cmd.data);
      break;
    case 'deleteAddress': {
      const a = s.addresses.find((x) => x.id === cmd.id);
      check(a && !a.defaultShipping && !a.defaultBilling, 'Clear address defaults before deleting');
      check(get(a.customerId).status !== 'Closed', 'Closed account');
      s.addresses = s.addresses.filter((x) => x !== a);
      log(a.customerId, 'Address deleted', a.label, a.id);
      break;
    }
    case 'bulk': {
      check(
        cmd.ids.length && new Set(cmd.ids).size === cmd.ids.length,
        'Choose distinct customers',
      );
      for (const id of cmd.ids) {
        const c = edit(id);
        check(c.status !== 'Closed', 'Closed account');
        const op = cmd.operation;
        if (op === 'Activate' || op === 'Deactivate') {
          check(
            c.status === (op === 'Activate' ? 'Inactive' : 'Active'),
            'Only active and inactive accounts can change in bulk',
          );
          status(id, {
            status: op === 'Activate' ? 'Active' : 'Inactive',
            effective: today,
            review: '',
            reason: 'Admin status update',
            notes: '',
            capabilities: [],
          });
        } else if (op === 'Tag') {
          check(cmd.value.trim(), 'Enter tags');
          c.tags = [
            ...new Set(
              (c.tags + ',' + cmd.value)
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean),
            ),
          ].join(', ');
          log(id, 'Profile updated', 'Tags added');
        } else {
          check(
            ['Assign', 'Remove'].includes(op) && c.groups.includes(cmd.value) === (op === 'Remove'),
            'Check existing membership',
          );
          membership(
            c,
            op === 'Assign' ? [...c.groups, cmd.value] : c.groups.filter((x) => x !== cmd.value),
          );
        }
      }
      break;
    }
    case 'status':
      status(cmd.id, cmd.data);
      break;
    case 'note': {
      get(cmd.id);
      const old = s.notes.find((n) => n.id === cmd.noteId);
      check(!cmd.noteId || (old?.customerId === cmd.id && old.by === by), 'Note cannot be edited');
      check(cmd.category.trim() && cmd.content.trim(), 'Category and note required');
      const id = cmd.noteId || uid();
      s.notes = s.notes
        .filter((x) => x.id !== id)
        .concat({
          id,
          customerId: cmd.id,
          category: cmd.category,
          content: cmd.content,
          by,
          createdAt: old?.createdAt ?? now,
          updatedAt: now,
        });
      log(
        cmd.id,
        old ? 'Internal note edited' : 'Internal note added',
        cmd.category,
        id,
        old?.content,
        cmd.content,
      );
      break;
    }
    case 'freeze': {
      const c = edit(cmd.id);
      check(
        cmd.reason.trim() && typeof cmd.frozen === 'boolean' && cmd.frozen !== c.frozen,
        'Check reason and wallet status',
      );
      c.frozen = cmd.frozen;
      log(c.id, c.frozen ? 'Wallet frozen' : 'Wallet unfrozen', cmd.reason);
      break;
    }
    case 'adjust': {
      const e = adjustment(s, get(cmd.id), cmd.data);
      s.entries.push(e);
      log(
        cmd.id,
        e.ledger === 'Wallet'
          ? e.amount > 0
            ? 'Wallet credit posted'
            : 'Wallet debit posted'
          : 'Reward points updated',
        e.reason,
        e.id,
        String(e.before),
        String(e.after),
      );
      result = e.id;
      break;
    }
    case 'group': {
      const g = groupSchema.parse(cmd.data),
        old = s.groups.find((x) => x.id === g.id);
      check(!g.id || old, 'Group not found');
      check(
        !s.groups.some((x) => x.id !== g.id && x.code.toLowerCase() === g.code.toLowerCase()),
        'Group code in use',
      );
      check(g.active || !g.id || config.defaultGroup !== g.id, 'Change the default group first');
      result = g.id || uid();
      s.groups = s.groups
        .filter((x) => x !== old)
        .concat({ ...g, id: result, createdAt: old?.createdAt ?? now, updatedAt: now })
        .sort((a, b) => a.order - b.order);
      break;
    }
    case 'deleteGroup':
      check(
        s.groups.some((x) => x.id === cmd.id) &&
          config.defaultGroup !== cmd.id &&
          !db.all.some((p) => p.groups.includes(cmd.id)) &&
          !s.segments.some((x) =>
            x.rules.some((r) => r.field === 'groups' && r.value === cmd.id),
          ) &&
          !s.events.some((e) => e.reference === cmd.id),
        'Group has dependent records. Deactivate it instead.',
      );
      s.groups = s.groups.filter((x) => x.id !== cmd.id);
      break;
    case 'segment': {
      const v = validateSegment(s, cmd.data),
        old = s.segments.find((x) => x.id === v.id);
      check(!v.id || old, 'Segment not found');
      result = v.id || uid();
      s.segments = s.segments
        .filter((x) => x !== old)
        .concat({
          ...v,
          id: result,
          createdBy: old?.createdBy ?? by,
          evaluated: now,
          createdAt: old?.createdAt ?? now,
          updatedAt: now,
        });
      break;
    }
    case 'deleteSegment':
      check(
        s.segments.some((x) => x.id === cmd.id),
        'Unknown segment',
      );
      s.segments = s.segments.filter((x) => x.id !== cmd.id);
      break;
    case 'tier': {
      const t = tierSchema.parse(cmd.data);
      check(!t.id || s.tiers.some((x) => x.id === t.id), 'Tier not found');
      check(t.active || t.id !== config.defaultTier, 'Change the default tier first');
      check(
        !s.tiers.some(
          (x) =>
            x.id !== t.id && (x.name.toLowerCase() === t.name.toLowerCase() || x.order === t.order),
        ),
        'Use a unique tier name and order',
      );
      result = t.id || uid();
      s.tiers = s.tiers
        .filter((x) => x.id !== t.id)
        .concat({ ...t, id: result })
        .sort((a, b) => a.order - b.order);
      break;
    }
    case 'settings': {
      const v = settingsSchema.parse(cmd.data);
      validateGroups(s, v.defaultGroup ? [v.defaultGroup] : []);
      check(
        s.tiers.some((t) => t.id === v.defaultTier && t.active),
        'Choose an active tier',
      );
      s.settings = v;
      break;
    }
    default:
      throw Error('Unknown customer operation');
  }
  saveCustomers(s);
  return { id: result };
}
