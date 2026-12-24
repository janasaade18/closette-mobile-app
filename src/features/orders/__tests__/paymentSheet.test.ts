import { initPaymentSheet, initStripe, presentPaymentSheet } from '@stripe/stripe-react-native';

import { payInSheet } from '../paymentSheet';

jest.mock('@stripe/stripe-react-native', () => ({
  PaymentSheetError: { Failed: 'Failed', Canceled: 'Canceled', Timeout: 'Timeout' },
  initStripe: jest.fn(async () => undefined),
  initPaymentSheet: jest.fn(async () => ({})),
  presentPaymentSheet: jest.fn(async () => ({})),
}));
jest.mock('@/constants/theme', () => ({ Colors: { light: {} } }));
jest.mock('expo-linking', () => ({ createURL: (path: string) => `closettemobileapp://${path}` }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { appOwnership: null } }));

const input = { clientSecret: 'pi_1_secret_2', publishableKey: 'pk_test_1', customerName: 'Sam' };

describe('payInSheet', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the form for this payment', async () => {
    expect(await payInSheet(input)).toEqual({ paid: true, message: null });
    expect(initStripe).toHaveBeenCalledWith(expect.objectContaining({ publishableKey: 'pk_test_1' }));
    expect(initPaymentSheet).toHaveBeenCalledWith(
      expect.objectContaining({ paymentIntentClientSecret: 'pi_1_secret_2' }),
    );
  });

  it('closing the form is not an error', async () => {
    (presentPaymentSheet as jest.Mock).mockResolvedValueOnce({ error: { code: 'Canceled', message: 'x' } });
    expect(await payInSheet(input)).toEqual({ paid: false, message: null });
  });

  it('says why it failed', async () => {
    (presentPaymentSheet as jest.Mock).mockResolvedValueOnce({ error: { code: 'Failed', message: 'No connection.' } });
    expect(await payInSheet(input)).toEqual({ paid: false, message: 'No connection.' });
  });

  it('does not open a form that could not be prepared', async () => {
    (initPaymentSheet as jest.Mock).mockResolvedValueOnce({ error: { code: 'Failed', message: 'Wrong key.' } });
    expect(await payInSheet(input)).toEqual({ paid: false, message: 'Wrong key.' });
    expect(presentPaymentSheet).not.toHaveBeenCalled();
  });
});
