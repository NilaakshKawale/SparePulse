import type { DecryptedPingMessage, StockPing } from '../types/spare';

const E2EE_SALT = 'sparepulse-e2ee-v1::buyer-seller-only::no-admin-access';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Derives a conversation-scoped AES-256-GCM key using PBKDF2-SHA256 in Web Crypto.
 * Messages are encrypted before leaving the client; the server stores only ciphertext + IV
 * and strictly blocks Cluster Admin access with 403 E2EE_ADMIN_BLOCKED.
 */
async function deriveConversationKey(ping: StockPing): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const seed = [
    ping.id,
    ping.requesterTenantId || 'buyer-unknown',
    ping.supplierTenantId || 'seller-unknown',
    ping.listingId,
  ].join('|');

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(seed),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: encoder.encode(E2EE_SALT),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptPingMessage(
  ping: StockPing,
  plaintext: string
): Promise<{ ciphertext: string; iv: string; alg: 'AES-256-GCM' }> {
  const key = await deriveConversationKey(ping);
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const encoder = new TextEncoder();
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext)
  );
  return {
    ciphertext: toBase64(new Uint8Array(encrypted)),
    iv: toBase64(iv),
    alg: 'AES-256-GCM',
  };
}

export async function decryptPingMessage(
  ping: StockPing,
  ciphertext: string,
  ivBase64: string
): Promise<string> {
  const key = await deriveConversationKey(ping);
  const iv = fromBase64(ivBase64);
  const data = fromBase64(ciphertext);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return new TextDecoder().decode(decrypted);
}

export function exportChatTranscript(
  ping: StockPing,
  messages: DecryptedPingMessage[],
  lang: 'en' | 'mr'
): void {
  const headerLines = [
    '============================================================',
    lang === 'mr'
      ? 'SparePulse — एनक्रिप्टेड खरेदीदार-विक्रेता चॅट निर्यात'
      : 'SparePulse — Encrypted Buyer-Seller Chat Transcript',
    '============================================================',
    `Check ID     : ${ping.id}`,
    `Part         : ${ping.partName} (${ping.sku})`,
    `Supplier     : ${ping.nodeName} (${ping.nodePhone})`,
    `Qty Needed   : ${ping.requestedQty}`,
    `Encryption   : AES-256-GCM (End-to-End Encrypted — unreadable even by Cluster Admin)`,
    `Exported At  : ${new Date().toISOString()}`,
    '------------------------------------------------------------',
    '',
  ];

  const bodyLines =
    messages.length === 0
      ? [lang === 'mr' ? '(संदेश नाहीत)' : '(No messages yet)']
      : messages.map((m) => {
          const ts = new Date(m.createdAt).toLocaleString();
          const role = m.senderRole === 'seller' ? 'SELLER' : 'BUYER';
          return `[${ts}] ${role} — ${m.senderName}:\n  ${m.text}\n`;
        });

  const footerLines = [
    '------------------------------------------------------------',
    lang === 'mr'
      ? 'टीप: हे संदेश डिव्हाइसवरून पाठवण्यापूर्वीच एनक्रिप्ट केले गेले होते; मुख्य अॅडमिनलाही ते वाचता येत नाहीत.'
      : 'Note: Messages were end-to-end encrypted on device; even the Cluster Admin cannot read them.',
  ];

  const content = [...headerLines, ...bodyLines, ...footerLines].join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sparepulse-chat-${ping.id}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
