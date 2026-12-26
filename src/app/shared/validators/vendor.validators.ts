import { ValidatorFn, Validators } from '@angular/forms';

import { phoneE164Validator } from './phone-e164.validator';
import { httpUrlValidator } from './url.validator';

export const VENDOR_TEXT_MAX_LENGTH = 255;
/**
 * UpdateVendorRequest limits logos to 15,000 KiB. Its image and mimes
 * rules both apply, so the image rule excludes SVG.
 */
const VENDOR_LOGO_MAX_BYTES = 15000 * 1024;
const VENDOR_LOGO_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/webp',
] as const;
const VENDOR_LOGO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const VENDOR_LOGO_ACCEPT = [...VENDOR_LOGO_TYPES, ...VENDOR_LOGO_EXTENSIONS].join(',');

export function vendorNameValidators(): ValidatorFn[] {
  return [Validators.required, Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function vendorPhoneValidators(): ValidatorFn[] {
  return [phoneE164Validator(), Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

/**
 * `['nullable', 'string', 'max:255', 'url']` — identical in all three vendor
 * requests (admin store/update and the portal's own `Vendor\Vendor\UpdateVendorRequest`),
 * so the `url` half belongs here rather than in one caller.
 */
export function vendorWebsiteValidators(): ValidatorFn[] {
  return [httpUrlValidator(), Validators.maxLength(VENDOR_TEXT_MAX_LENGTH)];
}

export function validateVendorLogo(file: File): string | null {
  const unknownType = !file.type || file.type === 'application/octet-stream';
  const supported = unknownType
    ? VENDOR_LOGO_EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(extension))
    : VENDOR_LOGO_TYPES.some((type) => type === file.type);
  if (!supported) {
    return 'vendorProfile.form.logoInvalidType';
  }
  if (file.size > VENDOR_LOGO_MAX_BYTES) {
    return 'vendorProfile.form.logoTooLarge';
  }
  return null;
}
