import { problemMessage, waitForPayment, type CheckoutStatus } from '../checkoutApi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

/** Answers in order, then repeats the last one. An Error is a lost connection. */
function answers(...list: (CheckoutStatus | Error)[]) {
  let index = 0;
  const check = async () => {
    const answer = list[Math.min(index, list.length - 1)];
    index += 1;
    if (answer instanceof Error) throw answer;
    return answer as CheckoutStatus;
  };
  return { check, pause: async () => undefined, asked: () => index };
}

describe('waitForPayment', () => {
  it('waits for the server to say paid', async () => {
    const server = answers('confirming', new Error('offline'), 'confirming', 'paid');
    expect(await waitForPayment('c1', server)).toBe('paid');
    expect(server.asked()).toBe(4);
  });

  it('asks again before saying a closed page was not paid', async () => {
    expect(await waitForPayment('c1', answers('open', 'paid'))).toBe('paid');
    expect(await waitForPayment('c1', answers('open'))).toBe('open');
  });

  it('never says unpaid when it does not know', async () => {
    expect(await waitForPayment('c1', { ...answers('confirming'), tries: 3 })).toBe('confirming');
    expect(await waitForPayment('c1', { ...answers(new Error('offline')), tries: 3 })).toBe('confirming');
  });

  it('one look at a page that is still open says open', async () => {
    expect(await waitForPayment('c1', { ...answers('open'), tries: 1 })).toBe('open');
  });
});

describe('problemMessage', () => {
  it('names the item', () => {
    expect(problemMessage({ name: 'Hat', size: null, problem: 'unavailable' })).toBe('Hat is no longer available.');
    expect(problemMessage({ name: 'Boots', size: '39', problem: 'size_unavailable' })).toBe(
      'Boots is no longer available in EU 39.',
    );
  });
});
