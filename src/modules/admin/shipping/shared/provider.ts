import { availability, type CheckInput, type Network, type Partner, type Settings } from './domain';

/** A backend carrier adapter can replace the mock without changing the shipment repository. */
export interface ShippingProvider {
  check(network: Network, input: CheckInput, today: string): ReturnType<typeof availability>;
  register(
    partner: Partner,
    sequence: number,
    settings: Settings,
  ): { awb: string; tracking: string };
  /** Reference of one operation. Repeating a reference must not create a second event. */
  acknowledge(
    operation: 'pickup' | 'tracking' | 'delivery' | 'failure' | 'rto',
    shipmentId: string,
  ): { reference: string; mock: true };
}
export const mockProvider: ShippingProvider = {
  check: availability,
  register(partner, sequence, settings) {
    const number = String(sequence).padStart(8, '0');
    return {
      awb: settings.awbFormat.replace('{PARTNER}', partner.code).replace('{SEQ}', number),
      tracking: partner.trackingPrefix + '-' + number,
    };
  },
  acknowledge: (operation, shipmentId) => ({
    reference:
      'SIM-' + operation.toUpperCase() + '-' + shipmentId + '-' + crypto.randomUUID().slice(0, 8),
    mock: true,
  }),
};
