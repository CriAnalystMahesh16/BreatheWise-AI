import { describe, it, expect } from 'vitest';
import { sanitizeText, sanitizeObject } from '../src/utils/sanitizer.js';

describe('Security Hardening & Input Sanitization', () => {
  it('strips XSS vectors, scripts, and javascript: protocols', () => {
    const maliciousXSS = '<script>alert("pwned")</script>Hello World';
    expect(sanitizeText(maliciousXSS)).toBe('Hello World');

    const javascriptProtocol = 'javascript:alert(1)';
    expect(sanitizeText(javascriptProtocol)).toBe('alert(1)');
  });

  it('filters control characters and non-printable bytes', () => {
    const textWithNullByte = 'Safe text\u0000with null\u0007byte';
    expect(sanitizeText(textWithNullByte)).toBe('Safe textwith nullbyte');
  });

  it('prevents Prototype Pollution on deep object structures', () => {
    const maliciousPayload = JSON.parse(`{
      "safeKey": "safe value",
      "__proto__": { "polluted": true },
      "constructor": { "polluted": true },
      "nested": {
        "prototype": { "polluted": true },
        "valid": "valid"
      }
    }`);

    const cleaned = sanitizeObject(maliciousPayload) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned['nested'], 'prototype')).toBe(false);
    expect(cleaned['safeKey']).toBe('safe value');
    expect((cleaned['nested'] as Record<string, unknown>)['valid']).toBe('valid');
  });

  it('strips NoSQL injection operators ($where, $gt, etc.)', () => {
    const nosqlPayload = {
      $where: 'sleep(5000)',
      username: 'admin',
      $gt: '',
    };

    const cleaned = sanitizeObject(nosqlPayload) as Record<string, unknown>;
    expect(cleaned['$where']).toBeUndefined();
    expect(cleaned['$gt']).toBeUndefined();
    expect(cleaned['username']).toBe('admin');
  });
});
