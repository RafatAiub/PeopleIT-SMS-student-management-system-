// B077: staff phones are stored in one local format.
import { tidyPhone } from '../src/utils/phone';

describe('tidyPhone', () => {
  it('stores BD mobiles as 01XXXXXXXXX whatever way they were typed', () => {
    expect(tidyPhone('8801793490477')).toBe('01793490477');
    expect(tidyPhone('+880 1793-490477')).toBe('01793490477');
    expect(tidyPhone(' 01711967274 ')).toBe('01711967274');
  });
  it('keeps other numbers as typed and passes empty values through', () => {
    expect(tidyPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
    expect(tidyPhone('')).toBe('');
    expect(tidyPhone(null)).toBeNull();
    expect(tidyPhone(undefined)).toBeUndefined();
  });
});
