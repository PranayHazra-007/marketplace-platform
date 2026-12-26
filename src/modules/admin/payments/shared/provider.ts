import type { Attempt, FailureCode, Outcome } from './domain';
import { failures } from './domain';

export type ProviderResult = {
  status: Extract<
    Attempt['status'],
    'Pending' | 'Authorized' | 'Successful' | 'Failed' | 'Expired'
  >;
  reference: string;
  failureCode: FailureCode | '';
  failureReason: string;
};
/** A real gateway adapter will implement this on the backend. Inputs never include credentials. */
export interface PaymentProvider {
  charge(request: { reference: string; outcome: Outcome; failure: FailureCode }): ProviderResult;
  capture(request: { reference: string; fail: boolean }): ProviderResult;
}
const result = (
  status: ProviderResult['status'],
  reference: string,
  failureCode: FailureCode | '' = '',
): ProviderResult => ({
  status,
  reference: 'SIM-' + reference,
  failureCode,
  failureReason: failureCode && failures[failureCode],
});
export const mockProvider: PaymentProvider = {
  charge({ reference, outcome, failure }) {
    if (outcome === 'Failed') return result('Failed', reference, failure);
    if (outcome === 'Timeout') return result('Failed', reference, 'TIMEOUT');
    if (outcome === 'Expired') return result('Expired', reference, 'EXPIRED');
    return result(outcome === 'Success' ? 'Successful' : outcome, reference);
  },
  capture: ({ reference, fail }) =>
    fail ? result('Failed', reference, 'PROVIDER') : result('Successful', reference),
};
