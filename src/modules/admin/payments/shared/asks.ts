import { money } from '../../orders/shared/domain';
import { failures, outcomes, type Command, type FailureCode, type Outcome } from './domain';
import { rupees, toMinor } from './format';

export type Form = Record<string, string | number | boolean>;
export type Ask<C = Command> = {
  title: string;
  description?: string;
  data?: Form;
  choices?: Record<string, readonly string[]>;
  destructive?: boolean;
  submit: (data: Form) => C;
  done?: (id: string) => void;
};
const reasons = Object.values(failures);
const codeOf = (reason: unknown) =>
  (Object.keys(failures) as FailureCode[]).find((c) => failures[c] === reason) ?? 'DECLINED';
export const asks = {
  simulate: (id: string): Ask => ({
    title: 'Simulate provider response',
    description: 'No real payment is made. A successful result posts one mock transaction.',
    data: { outcome: 'Success', failureReason: failures.DECLINED },
    choices: { outcome: outcomes.filter((o) => o !== 'Pending'), failureReason: reasons },
    submit: (d) => ({
      action: 'simulate',
      id,
      outcome: d.outcome as Outcome,
      failure: codeOf(d.failureReason),
    }),
  }),
  capture: (id: string, authorized: number): Ask => ({
    title: 'Capture authorized payment',
    description: money(authorized) + ' is held. Capturing less releases the remainder.',
    data: { amount: rupees(authorized), simulateCaptureFailure: false },
    submit: (d) => ({
      action: 'capture',
      id,
      amount: toMinor(Number(d.amount)),
      fail: !!d.simulateCaptureFailure,
    }),
  }),
  close: (id: string, authorized: boolean): Ask => ({
    title: authorized ? 'Void authorization' : 'Cancel payment attempt',
    description: 'The attempt stays in the payment history.',
    data: { reason: '' },
    destructive: true,
    submit: (d) => ({ action: authorized ? 'void' : 'cancel', id, reason: String(d.reason) }),
  }),
  collect: (id: string, eligible: number, confirm: boolean): Ask => ({
    title: 'Record mock cash collection',
    description:
      money(eligible) +
      ' can be collected for delivered items. Enter 0 for a failed visit. Give a reason for any shortage.',
    data: {
      amount: rupees(eligible),
      collector: 'Demo Collector 01',
      reason: '',
      ...(confirm ? { cashCountConfirmed: false } : {}),
    },
    submit: ((key) => (d: Form) => ({
      action: 'collect' as const,
      id,
      amount: toMinor(Number(d.amount)),
      collector: String(d.collector),
      reason: String(d.reason),
      confirmed: !!d.cashCountConfirmed,
      key,
    }))(crypto.randomUUID()),
  }),
  remit: (id: string, held: number, confirm: boolean): Ask => ({
    title: 'Record mock remittance',
    description:
      'The collector holds ' +
      money(held) +
      '. A hand-over never creates a second customer payment.',
    data: {
      amount: rupees(held),
      reference: '',
      reason: '',
      ...(confirm ? { handOverConfirmed: false } : {}),
    },
    submit: ((key) => (d: Form) => ({
      action: 'remit' as const,
      id,
      amount: toMinor(Number(d.amount)),
      reference: String(d.reference),
      reason: String(d.reason),
      confirmed: !!d.handOverConfirmed,
      key,
    }))(crypto.randomUUID()),
  }),
  reverse: (id: string): Ask => ({
    title: 'Reverse wallet payment',
    description:
      'Posts one corrective credit to the customer wallet ledger. The original debit is kept.',
    data: { reason: '' },
    destructive: true,
    submit: (d) => ({ action: 'reverse', id, reason: String(d.reason) }),
  }),
};
