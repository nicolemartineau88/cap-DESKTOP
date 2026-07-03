/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';

// Retrieve key from env, or use a hardcoded default for safe fallback
const ENCRYPTION_KEY = process.env.DB_ENCRYPTION_KEY 
  ? crypto.createHash('sha256').update(process.env.DB_ENCRYPTION_KEY).digest()
  : crypto.createHash('sha256').update('crypto-auto-publisher-default-secret-key-2026').digest();

const IV_LENGTH = 16; // For AES, this is always 16 bytes

/**
 * Encrypts cleartext into a secure format with an IV prefix.
 */
export function encrypt(text: string): string {
  if (!text) return '';
  try {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    // Return iv and encrypted content joined by a colon
    return `${iv.toString('hex')}:${encrypted}`;
  } catch (error: any) {
    console.error('Encryption failed:', error);
    return text; // Fallback to plain text on severe error to prevent crash
  }
}

/**
 * Decrypts the cipher text back into cleartext.
 */
export function decrypt(encryptedText: string): string {
  if (!encryptedText) return '';
  try {
    const parts = encryptedText.split(':');
    if (parts.length !== 2) {
      // Not encrypted, or in another format
      return encryptedText;
    }
    const iv = Buffer.from(parts[0], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', ENCRYPTION_KEY, iv);
    let decrypted = decipher.update(parts[1], 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error: any) {
    console.error('Decryption failed:', error);
    return encryptedText; // Fallback to raw text
  }
}

/**
 * Masks sensitive cleartext values.
 */
export function maskValue(value: string): string {
  if (!value) return '';
  if (value.length <= 8) {
    return '********';
  }
  return `${value.substring(0, 4)}...${value.substring(value.length - 4)}`;
}
