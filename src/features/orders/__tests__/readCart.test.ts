import { readCart } from '../CartContext';

jest.mock('@react-native-async-storage/async-storage', () => ({}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/features/auth/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

describe('readCart', () => {
  it('reads back what was saved', () => {
    const saved = [{ product: { id: 'shirt', name: 'Shirt' }, quantity: 2 }];
    expect(readCart(JSON.stringify(saved))).toEqual(saved);
  });

  it('starts empty instead of crashing on something unreadable', () => {
    expect(readCart(null)).toEqual([]);
    expect(readCart('{oops')).toEqual([]);
    expect(readCart('{"a":1}')).toEqual([]);
    expect(readCart('[null,{"quantity":1},{"product":{"id":"x"},"quantity":0}]')).toEqual([]);
  });
});
