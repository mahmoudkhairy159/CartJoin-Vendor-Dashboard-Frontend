import { FormControl } from '@angular/forms';

import { httpUrlValidator, isHttpUrl } from './url.validator';

describe('httpUrlValidator', () => {
  const validate = (value: string): Record<string, unknown> | null =>
    httpUrlValidator()(new FormControl(value));

  it('accepts a blank value, because the backend rule is nullable', () => {
    expect(validate('')).toBeNull();
    expect(validate('   ')).toBeNull();
    expect(httpUrlValidator()(new FormControl(null))).toBeNull();
  });

  it('accepts a full http(s) address', () => {
    expect(validate('https://example.com')).toBeNull();
    expect(validate('http://example.com')).toBeNull();
    expect(validate('https://shop.example.co.uk/store?ref=1#top')).toBeNull();
    expect(validate('https://example.com:8443/path')).toBeNull();
  });

  it('rejects a bare domain, which Laravel’s `url` rule also rejects', () => {
    expect(validate('example.com')).toEqual({ url: true });
    expect(validate('www.example.com')).toEqual({ url: true });
  });

  it('rejects a scheme with no host', () => {
    expect(validate('https://')).toEqual({ url: true });
  });

  /**
   * `filter_var` accepts these and so does Laravel, but a store website is
   * rendered as a link — a `javascript:` or `mailto:` value is never what the
   * vendor meant and is worth refusing on the way in.
   */
  it('rejects schemes that are not http or https', () => {
    expect(validate('javascript:alert(1)')).toEqual({ url: true });
    expect(validate('mailto:someone@example.com')).toEqual({ url: true });
    expect(validate('file:///etc/passwd')).toEqual({ url: true });
    expect(validate('ftp://example.com')).toEqual({ url: true });
  });

  it('trims before judging, so a padded address still passes', () => {
    expect(validate('  https://example.com  ')).toBeNull();
  });

  it('exposes the predicate on its own', () => {
    expect(isHttpUrl('https://example.com')).toBe(true);
    expect(isHttpUrl('example.com')).toBe(false);
  });
});
