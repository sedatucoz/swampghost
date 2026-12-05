const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: 'c',
  Ç: 'c',
  ğ: 'g',
  Ğ: 'g',
  ı: 'i',
  I: 'i',
  İ: 'i',
  ö: 'o',
  Ö: 'o',
  ş: 's',
  Ş: 's',
  ü: 'u',
  Ü: 'u',
};

const BLOCKED_TERMS: readonly string[] = [
  'amk',
  'aq',
  'amq',
  'orospu',
  'orspu',
  'piç',
  'pic',
  'siktir',
  'sikik',
  'sikeyim',
  'yarrak',
  'yarak',
  'göt',
  'gotveren',
  'ibne',
  'puşt',
  'pust',
  'kahpe',
  'kaltak',
  'pezevenk',
  'gerizekali',
  'salak',
  'aptal',
  'mal',
  'fuck',
  'fack',
  'fuk',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'nazi',
  'hitler',
  'porn',
  'porno',
  'sex',
];

const EXACT_ONLY_BLOCKED = new Set(['aq', 'mal', 'pic', 'got', 'sex']);

export interface UsernameValidationResult {
  valid: boolean;
  displayName: string;
  normalizedKey: string;
  error?: string;
}

/**
 * Collapses whitespace and trims raw display name input.
 */
export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/**
 * Converts a display username into a deterministic ASCII lowercase uniqueness key
 * matching Firestore rule `^[a-z0-9_-]+$` (3..24 chars).
 */
export function normalizeUsernameKey(raw: string): string {
  const cleaned = sanitizeDisplayName(raw);
  let out = '';
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const mapped = TURKISH_CHAR_MAP[ch] ?? ch.toLowerCase();
    if (mapped === ' ') {
      out += '_';
    } else if (/^[a-z0-9_-]$/.test(mapped)) {
      out += mapped;
    }
  }
  return out.replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
}

function decodeLeetForFilter(input: string): string {
  return input
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/[^a-z]/g, '');
}

export function containsInappropriateContent(raw: string): boolean {
  const key = normalizeUsernameKey(raw);
  const compact = key.replace(/[_-]/g, '');
  const decoded = decodeLeetForFilter(key);
  const tokens = key.split(/[_-]+/).filter(Boolean);

  for (const rawTerm of BLOCKED_TERMS) {
    const term = normalizeUsernameKey(rawTerm).replace(/[_-]/g, '');
    if (!term) continue;
    if (EXACT_ONLY_BLOCKED.has(term)) {
      if (tokens.includes(term) || compact === term || decoded === term) {
        return true;
      }
    } else if (compact.includes(term) || decoded.includes(term)) {
      return true;
    }
  }
  return false;
}

const ALLOWED_DISPLAY_REGEX = /^[a-zA-Z0-9çğıöşüÇĞIİÖŞÜ _-]+$/;

export function validateUsername(raw: string): UsernameValidationResult {
  const displayName = sanitizeDisplayName(raw);
  const normalizedKey = normalizeUsernameKey(displayName);

  if (displayName.length < 3) {
    return {
      valid: false,
      displayName,
      normalizedKey,
      error: 'Kullanıcı adı en az 3 karakter olmalıdır.',
    };
  }
  if (displayName.length > 20) {
    return {
      valid: false,
      displayName,
      normalizedKey,
      error: 'Kullanıcı adı en fazla 20 karakter olabilir.',
    };
  }
  if (!ALLOWED_DISPLAY_REGEX.test(displayName)) {
    return {
      valid: false,
      displayName,
      normalizedKey,
      error: 'Yalnızca harf, rakam, boşluk, tire ve alt çizgi kullanılabilir.',
    };
  }
  if (normalizedKey.length < 3 || !/^[a-z0-9_-]+$/.test(normalizedKey)) {
    return {
      valid: false,
      displayName,
      normalizedKey,
      error: 'Kullanıcı adı en az 3 harf veya rakam içermelidir.',
    };
  }
  if (containsInappropriateContent(displayName)) {
    return {
      valid: false,
      displayName,
      normalizedKey,
      error: 'Bu kullanıcı adı uygunsuz içerik nedeniyle kullanılamaz.',
    };
  }

  return {
    valid: true,
    displayName,
    normalizedKey,
  };
}

/**
 * Generates a clean default guest/initial username derived from display name or random tag.
 */
export function buildDefaultUsername(seedName?: string | null, uidSuffix?: string): string {
  const suffix = (uidSuffix || Math.random().toString(36).slice(2, 6))
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase() || '101';

  if (seedName) {
    const cleaned = sanitizeDisplayName(seedName).replace(/[^a-zA-Z0-9çğıöşüÇĞIİÖŞÜ _-]/g, '').trim();
    const base = cleaned.slice(0, 14).trim();
    if (base.length >= 3 && !containsInappropriateContent(base)) {
      return `${base}_${suffix}`.slice(0, 20);
    }
  }
  return `Avci_${suffix}`;
}
