import { heightProblem } from '../options';

describe('heightProblem', () => {
  it('accepts an empty or sensible height', () => {
    expect(heightProblem('')).toBeNull();
    expect(heightProblem(' 170 ')).toBeNull();
    expect(heightProblem('165.5')).toBeNull();
  });

  it('rejects anything else', () => {
    for (const height of ['17', '1700', 'tall', '-170', '1e2']) {
      expect(heightProblem(height)).not.toBeNull();
    }
  });
});
