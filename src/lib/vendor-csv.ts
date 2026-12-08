export const INDIAN_STATES = [
  { code: '27', name: 'Maharashtra' },
  { code: '24', name: 'Gujarat' },
  { code: '07', name: 'Delhi' },
  { code: '29', name: 'Karnataka' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '06', name: 'Haryana' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '21', name: 'Odisha' },
  { code: '19', name: 'West Bengal' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '36', name: 'Telangana' },
  { code: '03', name: 'Punjab' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '20', name: 'Jharkhand' },
  { code: '05', name: 'Uttarakhand' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '32', name: 'Kerala' },
  { code: '18', name: 'Assam' },
  { code: '30', name: 'Goa' },
  { code: '01', name: 'Jammu & Kashmir' },
  { code: '04', name: 'Chandigarh' },
] as const;

export const PAYMENT_TERMS_OPTIONS = [
  'Net 30 Days',
  'Net 15 Days',
  'Net 45 Days',
  'Net 60 Days',
  'Immediate / COD',
  '100% Advance',
  'Against Delivery',
] as const;

export const VENDOR_STATUS_OPTIONS = ['ACTIVE', 'INACTIVE'] as const;

export type VendorFormField =
  | 'name'
  | 'code'
  | 'gstin'
  | 'pan'
  | 'state'
  | 'address'
  | 'city'
  | 'contact_person'
  | 'phone'
  | 'email'
  | 'payment_terms'
  | 'currency'
  | 'status'
  | 'site';

export type ColumnMappingTarget = VendorFormField | 'IGNORE';

export interface VendorFieldSpec {
  field: VendorFormField;
  label: string;
  required: boolean;
  aliases: string[];
}

export const VENDOR_FORM_SCHEMA: VendorFieldSpec[] = [
  {
    field: 'name',
    label: 'Legal Business / Company Name',
    required: true,
    aliases: [
      'name',
      'vendor',
      'vendor name',
      'company',
      'company name',
      'legal name',
      'legal company name',
      'legal business / company name',
      'legal business name',
      'supplier',
      'supplier name',
      'party',
      'party name',
      'firm',
      'firm name',
      'organization',
      'business name',
      'm/s',
    ],
  },
  {
    field: 'code',
    label: 'Vendor Code',
    required: false,
    aliases: [
      'code',
      'vendor code',
      'vendor_code',
      'vendor id',
      'supplier code',
      'supplier_code',
      'supplier id',
      'party code',
      'vnd code',
    ],
  },
  {
    field: 'gstin',
    label: 'GSTIN (15-digit GST)',
    required: false,
    aliases: [
      'gstin',
      'gst',
      'gst no',
      'gst no.',
      'gst number',
      'gstin no',
      'gstin no.',
      'gstin/uin',
      'gstin (15-digit gst)',
      'gst registration',
    ],
  },
  {
    field: 'pan',
    label: 'PAN (10-character PAN)',
    required: false,
    aliases: [
      'pan',
      'pan no',
      'pan no.',
      'pan number',
      'pan card',
      'it pan',
      'pan (10-character pan)',
    ],
  },
  {
    field: 'state',
    label: 'Registered State',
    required: true,
    aliases: [
      'state',
      'registered state',
      'state name',
      'state/ut',
      'place of supply',
      'state code',
    ],
  },
  {
    field: 'address',
    label: 'Registered Address / Plant',
    required: false,
    aliases: [
      'address',
      'registered address',
      'registered address / plant',
      'plant address',
      'billing address',
      'office address',
      'full address',
      'street',
      'location',
      'area',
      'zone',
      'territory',
    ],
  },
  {
    field: 'city',
    label: 'City / District',
    required: false,
    aliases: ['city', 'city / district', 'district', 'town', 'taluka'],
  },
  {
    field: 'contact_person',
    label: 'Primary Contact Person',
    required: false,
    aliases: [
      'contact_person',
      'contactperson',
      'contact person',
      'primary contact person',
      'contact',
      'contact name',
      'spoc',
      'poc',
      'representative',
      'concerned person',
      'attention',
    ],
  },
  {
    field: 'phone',
    label: 'Phone / Mobile',
    required: false,
    aliases: [
      'phone',
      'phone / mobile',
      'mobile',
      'mob',
      'mob no',
      'mob no.',
      'mobile no',
      'mobile no.',
      'mobile number',
      'phone number',
      'contact no',
      'contact no.',
      'contact number',
      'tel',
      'telephone',
      'ph no',
    ],
  },
  {
    field: 'email',
    label: 'Email Address',
    required: false,
    aliases: ['email', 'email address', 'email id', 'e-mail', 'e-mail id', 'mail', 'official email'],
  },
  {
    field: 'payment_terms',
    label: 'Standard Payment Terms',
    required: false,
    aliases: [
      'payment_terms',
      'paymentterms',
      'payment terms',
      'standard payment terms',
      'terms',
      'terms of payment',
      'credit period',
      'credit days',
      'pay terms',
    ],
  },
  {
    field: 'currency',
    label: 'Currency',
    required: false,
    aliases: ['currency', 'curr', 'default currency'],
  },
  {
    field: 'status',
    label: 'Status',
    required: false,
    aliases: ['status', 'vendor status', 'active', 'is active'],
  },
  {
    field: 'site',
    label: 'Site',
    required: false,
    aliases: [
      'site',
      'site_id',
      'site id',
      'site code',
      'site name',
      'site code / id',
      'plant',
      'branch',
      'unit',
    ],
  },
];

export interface NormalizedVendorRow {
  code: string;
  name: string;
  gstin: string;
  pan: string;
  state: string;
  address: string;
  city: string;
  contact_person: string;
  phone: string;
  email: string;
  payment_terms: string;
  currency: string;
  status: 'ACTIVE' | 'INACTIVE';
  site: string;
}

export interface VendorRowValidation {
  rowNumber: number;
  csvLineNumber: number;
  raw: Record<string, string>;
  normalized: NormalizedVendorRow;
  errors: string[];
  warnings: string[];
  adjustments: string[];
  isValid: boolean;
}

export interface ColumnMappingEntry {
  index: number;
  header: string;
  target: ColumnMappingTarget;
  targetLabel: string;
  autoMatched: boolean;
}

export interface VendorCsvValidationResult {
  isFormatValid: boolean;
  fileError: string | null;
  headers: string[];
  columnMappings: ColumnMappingEntry[];
  matchedColumns: Array<{ header: string; field: VendorFormField; label: string }>;
  missingRequiredColumns: Array<{ field: VendorFormField; label: string }>;
  unknownColumns: string[];
  duplicateColumns: Array<{ field: VendorFormField; headers: string[] }>;
  structureAdjustments: string[];
  totalAdjustmentsCount: number;
  rows: VendorRowValidation[];
  validRowCount: number;
  invalidRowCount: number;
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_NO_STATE_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_REGEX = /^[A-Z0-9_-]+$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

const CITY_OR_AREA_TO_STATE: Array<{ pattern: RegExp; city?: string; state: string }> = [
  // Jharkhand hubs & common spellings
  { pattern: /\b(dhanbad|fhanbad)\b/i, city: 'Dhanbad', state: 'Jharkhand' },
  { pattern: /\b(ranchi)\b/i, city: 'Ranchi', state: 'Jharkhand' },
  { pattern: /\b(bokaro)\b/i, city: 'Bokaro', state: 'Jharkhand' },
  { pattern: /\b(jamshedpur)\b/i, city: 'Jamshedpur', state: 'Jharkhand' },
  { pattern: /\b(ramgarh|ramghargh)\b/i, city: 'Ramgarh', state: 'Jharkhand' },
  { pattern: /\b(hazaribagh|hazaribag)\b/i, city: 'Hazaribagh', state: 'Jharkhand' },
  { pattern: /\b(barkagaon|barkhagoan|barkhagon)\b/i, city: 'Barkagaon', state: 'Jharkhand' },
  { pattern: /\b(tandwa|chatra|kerendari)\b/i, city: 'Chatra', state: 'Jharkhand' },
  { pattern: /\b(govindpur|jharia|sindri|giridih|deoghar)\b/i, city: 'Dhanbad', state: 'Jharkhand' },
  // West Bengal hubs & common spellings
  { pattern: /\b(kolkata|calcutta)\b/i, city: 'Kolkata', state: 'West Bengal' },
  { pattern: /\b(asansol|asonsole)\b/i, city: 'Asansol', state: 'West Bengal' },
  { pattern: /\b(durgapur|howrah|siliguri|haldia)\b/i, state: 'West Bengal' },
  // Maharashtra
  { pattern: /\b(mumbai)\b/i, city: 'Mumbai', state: 'Maharashtra' },
  { pattern: /\b(pune|chakan)\b/i, city: 'Pune', state: 'Maharashtra' },
  { pattern: /\b(nagpur|nashik|thane|aurangabad|kolhapur|navi mumbai)\b/i, state: 'Maharashtra' },
  // Telangana
  { pattern: /\b(hyderabad|hydrabad|hadrabad|hyd|secunderabad)\b/i, city: 'Hyderabad', state: 'Telangana' },
  // Karnataka
  { pattern: /\b(bengaluru|bangalore)\b/i, city: 'Bengaluru', state: 'Karnataka' },
  { pattern: /\b(mysore|mysuru|hubli|mangalore)\b/i, state: 'Karnataka' },
  // Tamil Nadu
  { pattern: /\b(chennai|madras)\b/i, city: 'Chennai', state: 'Tamil Nadu' },
  { pattern: /\b(coimbatore|hosur|madurai|trichy|salem)\b/i, state: 'Tamil Nadu' },
  // Gujarat
  { pattern: /\b(ahmedabad|surat|vadodara|baroda|rajkot|vapi|jamnagar|gandhinagar)\b/i, state: 'Gujarat' },
  // Haryana & common spelling
  { pattern: /\b(hyriyana|haryana)\b/i, state: 'Haryana' },
  { pattern: /\b(gurgaon|gurugram|faridabad|panipat|ambala|hisar|manesar|rohtak)\b/i, state: 'Haryana' },
  // Rajasthan
  { pattern: /\b(jaipur|udaipur|jodhpur|kota|bhiwadi|alwar)\b/i, state: 'Rajasthan' },
  // Uttar Pradesh
  { pattern: /\b(noida|greater noida|ghaziabad|lucknow|kanpur|varanasi|agra|meerut)\b/i, state: 'Uttar Pradesh' },
  // Bihar
  { pattern: /\b(patna|gaya|muzaffarpur|bhagalpur)\b/i, state: 'Bihar' },
  // Odisha
  { pattern: /\b(bhubaneswar|cuttack|rourkela|angul|jharsuguda|paradip)\b/i, state: 'Odisha' },
  // Chhattisgarh
  { pattern: /\b(raipur|bilaspur|bhilai|korba)\b/i, state: 'Chhattisgarh' },
  // Madhya Pradesh
  { pattern: /\b(indore|bhopal|jabalpur|gwalior|singrauli)\b/i, state: 'Madhya Pradesh' },
  // Punjab
  { pattern: /\b(ludhiana|jalandhar|amritsar|mohali|patiala)\b/i, state: 'Punjab' },
  // Delhi
  { pattern: /\b(new delhi|delhi|okhla|bawana)\b/i, city: 'New Delhi', state: 'Delhi' },
  // Kerala / AP / Assam / Goa
  { pattern: /\b(kochi|cochin|thiruvananthapuram|kozhikode)\b/i, state: 'Kerala' },
  { pattern: /\b(visakhapatnam|vizag|vijayawada|tirupati|guntur)\b/i, state: 'Andhra Pradesh' },
  { pattern: /\b(guwahati|dibrugarh)\b/i, state: 'Assam' },
  { pattern: /\b(panaji|margao|vasco)\b/i, state: 'Goa' },
  // Explicit state-code tags embedded in Indian addresses e.g. "20-jh", "jh-825311", "19-WB", ", jh,"
  { pattern: /(?:^|[\s,-])(?:20[-\s]*)?jh(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'Jharkhand' },
  { pattern: /(?:^|[\s,-])(?:19[-\s]*)?wb(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'West Bengal' },
  { pattern: /(?:^|[\s,-])(?:27[-\s]*)?mh(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'Maharashtra' },
  { pattern: /(?:^|[\s,-])(?:24[-\s]*)?gj(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'Gujarat' },
  { pattern: /(?:^|[\s,-])(?:29[-\s]*)?ka(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'Karnataka' },
  { pattern: /(?:^|[\s,-])(?:33[-\s]*)?tn(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'Tamil Nadu' },
  { pattern: /(?:^|[\s,-])(?:36[-\s]*)?ts(?:[\s,-]*\d{6}|[\s,-]|$)/i, state: 'Telangana' },
];

function inferLocationDetails(text: string): { state: { code: string; name: string } | null; city: string | null } {
  const cleaned = cleanSingleLine(text);
  if (!cleaned) return { state: null, city: null };

  // First check direct state matching
  const direct = resolveIndianState(cleaned);
  if (direct) return { state: direct, city: null };

  for (const entry of CITY_OR_AREA_TO_STATE) {
    if (entry.pattern.test(cleaned)) {
      const st = STATE_BY_NAME.get(entry.state.toLowerCase()) || null;
      return { state: st, city: entry.city || null };
    }
  }

  return { state: null, city: null };
}

const PLACEHOLDER_VALUES = new Set([
  'N/A',
  'NA',
  'N.A.',
  'N.A',
  'NIL',
  'NONE',
  'NULL',
  '-',
  '--',
  '---',
  'UNREGISTERED',
  'NOT APPLICABLE',
]);

const FIELD_LABEL_BY_ID = new Map<VendorFormField, string>(
  VENDOR_FORM_SCHEMA.map((s) => [s.field, s.label])
);

const ALIAS_TO_SPEC = new Map<string, VendorFieldSpec>();
for (const spec of VENDOR_FORM_SCHEMA) {
  for (const alias of spec.aliases) {
    ALIAS_TO_SPEC.set(alias, spec);
  }
}

const STATE_BY_NAME = new Map<string, { code: string; name: string }>();
const STATE_BY_CODE = new Map<string, { code: string; name: string }>();
for (const st of INDIAN_STATES) {
  STATE_BY_NAME.set(st.name.toLowerCase(), st);
  STATE_BY_CODE.set(st.code, st);
}

const STATE_ABBR_TO_NAME: Record<string, string> = {
  mh: 'Maharashtra',
  mah: 'Maharashtra',
  gj: 'Gujarat',
  guj: 'Gujarat',
  dl: 'Delhi',
  'new delhi': 'Delhi',
  'nct of delhi': 'Delhi',
  ka: 'Karnataka',
  kar: 'Karnataka',
  tn: 'Tamil Nadu',
  hr: 'Haryana',
  rj: 'Rajasthan',
  up: 'Uttar Pradesh',
  od: 'Odisha',
  or: 'Odisha',
  orissa: 'Odisha',
  wb: 'West Bengal',
  ap: 'Andhra Pradesh',
  ts: 'Telangana',
  tg: 'Telangana',
  pb: 'Punjab',
  mp: 'Madhya Pradesh',
  cg: 'Chhattisgarh',
  ct: 'Chhattisgarh',
  jh: 'Jharkhand',
  uk: 'Uttarakhand',
  ua: 'Uttarakhand',
  uttaranchal: 'Uttarakhand',
  hp: 'Himachal Pradesh',
  br: 'Bihar',
  kl: 'Kerala',
  as: 'Assam',
  ga: 'Goa',
  jk: 'Jammu & Kashmir',
  'jammu and kashmir': 'Jammu & Kashmir',
  ch: 'Chandigarh',
};

const PAYMENT_TERMS_BY_LOWER = new Map<string, string>();
for (const term of PAYMENT_TERMS_OPTIONS) {
  PAYMENT_TERMS_BY_LOWER.set(term.toLowerCase(), term);
}

const PAYMENT_TERMS_ALIASES: Record<string, string> = {
  '30': 'Net 30 Days',
  '30d': 'Net 30 Days',
  '30 day': 'Net 30 Days',
  '30 days': 'Net 30 Days',
  '30 days credit': 'Net 30 Days',
  'net 30': 'Net 30 Days',
  'net-30': 'Net 30 Days',
  n30: 'Net 30 Days',
  '15': 'Net 15 Days',
  '15d': 'Net 15 Days',
  '15 day': 'Net 15 Days',
  '15 days': 'Net 15 Days',
  '15 days credit': 'Net 15 Days',
  'net 15': 'Net 15 Days',
  'net-15': 'Net 15 Days',
  n15: 'Net 15 Days',
  '45': 'Net 45 Days',
  '45d': 'Net 45 Days',
  '45 day': 'Net 45 Days',
  '45 days': 'Net 45 Days',
  '45 days credit': 'Net 45 Days',
  'net 45': 'Net 45 Days',
  'net-45': 'Net 45 Days',
  n45: 'Net 45 Days',
  '60': 'Net 60 Days',
  '60d': 'Net 60 Days',
  '60 day': 'Net 60 Days',
  '60 days': 'Net 60 Days',
  '60 days credit': 'Net 60 Days',
  'net 60': 'Net 60 Days',
  'net-60': 'Net 60 Days',
  n60: 'Net 60 Days',
  '0': 'Immediate / COD',
  '0 days': 'Immediate / COD',
  cod: 'Immediate / COD',
  immediate: 'Immediate / COD',
  'immediate payment': 'Immediate / COD',
  'immediate/cod': 'Immediate / COD',
  cash: 'Immediate / COD',
  'cash on delivery': 'Immediate / COD',
  advance: '100% Advance',
  adv: '100% Advance',
  prepaid: '100% Advance',
  '100% adv': '100% Advance',
  'full advance': '100% Advance',
  'against delivery': 'Against Delivery',
  'on delivery': 'Against Delivery',
  pod: 'Against Delivery',
  'against bill': 'Against Delivery',
};

const CURRENCY_ALIASES: Record<string, string> = {
  '₹': 'INR',
  rs: 'INR',
  'rs.': 'INR',
  'inr (₹)': 'INR',
  'indian rupee': 'INR',
  'indian rupees': 'INR',
  rupee: 'INR',
  rupees: 'INR',
  $: 'USD',
  us$: 'USD',
  'usd ($)': 'USD',
  dollar: 'USD',
  dollars: 'USD',
  'us dollar': 'USD',
  '€': 'EUR',
  euro: 'EUR',
  euros: 'EUR',
  '£': 'GBP',
  pound: 'GBP',
  pounds: 'GBP',
};

const STATUS_ALIASES: Record<string, 'ACTIVE' | 'INACTIVE'> = {
  active: 'ACTIVE',
  enabled: 'ACTIVE',
  yes: 'ACTIVE',
  y: 'ACTIVE',
  '1': 'ACTIVE',
  true: 'ACTIVE',
  approved: 'ACTIVE',
  'active (available in po)': 'ACTIVE',
  inactive: 'INACTIVE',
  disabled: 'INACTIVE',
  no: 'INACTIVE',
  n: 'INACTIVE',
  '0': 'INACTIVE',
  false: 'INACTIVE',
  blocked: 'INACTIVE',
  deactivated: 'INACTIVE',
  'inactive (hidden)': 'INACTIVE',
};

function normalizeHeaderKey(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function isPlaceholderValue(val: string): boolean {
  return PLACEHOLDER_VALUES.has(val.trim().toUpperCase());
}

function cleanSingleLine(val: string): string {
  return val.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function cleanAddressText(val: string): string {
  return val
    .replace(/\r?\n+/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/,\s*,+/g, ', ')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .trim();
}

export function resolveIndianState(input: string): { code: string; name: string } | null {
  const trimmed = cleanSingleLine(input);
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const byExactName = STATE_BY_NAME.get(lower);
  if (byExactName) return byExactName;

  const abbrName = STATE_ABBR_TO_NAME[lower];
  if (abbrName) {
    return STATE_BY_NAME.get(abbrName.toLowerCase()) || null;
  }

  const paddedCode = /^\d{1,2}$/.test(trimmed) ? trimmed.padStart(2, '0') : null;
  if (paddedCode && STATE_BY_CODE.has(paddedCode)) {
    return STATE_BY_CODE.get(paddedCode)!;
  }

  // Handle formats like "Maharashtra (27)", "27 - Maharashtra", "Maharashtra - 27"
  const parenMatch = trimmed.match(/^(.+?)\s*\((\d{1,2})\)$/);
  if (parenMatch) {
    const byName = STATE_BY_NAME.get(parenMatch[1].trim().toLowerCase());
    if (byName) return byName;
    const byCode = STATE_BY_CODE.get(parenMatch[2].padStart(2, '0'));
    if (byCode) return byCode;
  }

  const prefixMatch = trimmed.match(/^(\d{1,2})\s*[-:]\s*(.+)$/);
  if (prefixMatch) {
    const byCode = STATE_BY_CODE.get(prefixMatch[1].padStart(2, '0'));
    if (byCode) return byCode;
    const byName = STATE_BY_NAME.get(prefixMatch[2].trim().toLowerCase());
    if (byName) return byName;
  }

  const suffixMatch = trimmed.match(/^(.+?)\s*[-:]\s*(\d{1,2})$/);
  if (suffixMatch) {
    const byName = STATE_BY_NAME.get(suffixMatch[1].trim().toLowerCase());
    if (byName) return byName;
    const byCode = STATE_BY_CODE.get(suffixMatch[2].padStart(2, '0'));
    if (byCode) return byCode;
  }

  return null;
}

export function resolvePaymentTerms(input: string): string | null {
  const cleaned = cleanSingleLine(input);
  if (!cleaned) return 'Net 30 Days';
  const lower = cleaned.toLowerCase();
  return PAYMENT_TERMS_BY_LOWER.get(lower) || PAYMENT_TERMS_ALIASES[lower] || null;
}

/** Match an Excel/CSV header string to a Vendor Form field (exact alias, then clean fuzzy match). */
export function matchHeaderToField(header: string): VendorFieldSpec | null {
  const key = normalizeHeaderKey(header);
  if (!key) return null;

  const exact = ALIAS_TO_SPEC.get(key);
  if (exact) return exact;

  // Strip parenthetical hints e.g. "Vendor Name (Mandatory)" -> "vendor name"
  const withoutParens = key.replace(/\([^)]*\)/g, '').replace(/[*]+/g, '').replace(/\s+/g, ' ').trim();
  if (withoutParens && ALIAS_TO_SPEC.has(withoutParens)) {
    return ALIAS_TO_SPEC.get(withoutParens)!;
  }

  // Fuzzy keyword hints for common custom Excel columns
  if (/gstin|gst\s*(no|num|id)/.test(withoutParens)) return VENDOR_FORM_SCHEMA.find((s) => s.field === 'gstin')!;
  if (/\bpan\b/.test(withoutParens)) return VENDOR_FORM_SCHEMA.find((s) => s.field === 'pan')!;
  if (/(vendor|company|supplier|party|firm).*name/.test(withoutParens)) {
    return VENDOR_FORM_SCHEMA.find((s) => s.field === 'name')!;
  }
  if (/(vendor|supplier|party).*code/.test(withoutParens)) {
    return VENDOR_FORM_SCHEMA.find((s) => s.field === 'code')!;
  }
  if (/e-?mail/.test(withoutParens)) return VENDOR_FORM_SCHEMA.find((s) => s.field === 'email')!;
  if (/phone|mobile|mob\b|contact\s*no/.test(withoutParens)) {
    return VENDOR_FORM_SCHEMA.find((s) => s.field === 'phone')!;
  }
  if (/contact\s*(person|name)/.test(withoutParens)) {
    return VENDOR_FORM_SCHEMA.find((s) => s.field === 'contact_person')!;
  }
  if (/payment\s*term|credit\s*(days|period)/.test(withoutParens)) {
    return VENDOR_FORM_SCHEMA.find((s) => s.field === 'payment_terms')!;
  }
  if (/\bstate\b|place of supply/.test(withoutParens)) {
    return VENDOR_FORM_SCHEMA.find((s) => s.field === 'state')!;
  }
  if (/address/.test(withoutParens)) return VENDOR_FORM_SCHEMA.find((s) => s.field === 'address')!;
  if (/\bcity\b|district/.test(withoutParens)) return VENDOR_FORM_SCHEMA.find((s) => s.field === 'city')!;

  return null;
}

function countDelimiterOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      count++;
    }
  }
  return count;
}

function detectCsvDelimiter(text: string): { delimiter: ',' | ';' | '\t'; note: string | null } {
  const sampleLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (sampleLines.length === 0) return { delimiter: ',', note: null };

  const candidates: Array<',' | ';' | '\t'> = [',', ';', '\t'];
  let best: ',' | ';' | '\t' = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines.map((l) => countDelimiterOutsideQuotes(l, delim));
    const maxCount = Math.max(...counts);
    const minCount = Math.min(...counts);
    if (maxCount === 0) continue;
    // Prefer delimiters with consistent non-zero column counts across top lines
    const score = maxCount * 10 - (maxCount - minCount) * 2 + (delim === ',' ? 1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }

  if (best === ';') {
    return {
      delimiter: ';',
      note: 'Adjusted semicolon (;) separated Excel export to Vendor Form columns.',
    };
  }
  if (best === '\t') {
    return {
      delimiter: '\t',
      note: 'Adjusted tab-delimited spreadsheet data to Vendor Form columns.',
    };
  }
  return { delimiter: ',', note: null };
}

/** Parse delimited CSV/TSV/semicolon text into a 2D string matrix, handling quoted newlines. */
export function parseCsvRows(
  rawText: string
): { rows: string[][]; error: string | null; adjustments: string[] } {
  if (!rawText || !rawText.trim()) {
    return { rows: [], error: 'The uploaded file is empty.', adjustments: [] };
  }

  if (rawText.startsWith('PK\x03\x04')) {
    return {
      rows: [],
      error: 'Detected binary .xlsx archive in text mode; please parse with Excel workbook reader.',
      adjustments: [],
    };
  }

  if (rawText.startsWith('\xD0\xCF\x11\xE0') || rawText.includes('\u0000')) {
    return {
      rows: [],
      error:
        'Legacy binary Excel (.xls 97-2003) files cannot be read directly. Please save as .xlsx or .csv in Excel and upload again.',
      adjustments: [],
    };
  }

  const adjustments: string[] = [];
  const hasBom = rawText.startsWith('\uFEFF');
  const text = hasBom ? rawText.slice(1) : rawText;
  if (hasBom) {
    adjustments.push('Stripped Excel UTF-8 BOM marker.');
  }

  const { delimiter, note } = detectCsvDelimiter(text);
  if (note) adjustments.push(note);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      i++;
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentCell.trim());
      if (currentRow.some((c) => c.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  if (inQuotes) {
    return { rows: [], error: 'Malformed CSV: unclosed quote detected.', adjustments };
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((c) => c.length > 0)) {
    rows.push(currentRow);
  }

  if (rows.length < 2) {
    return {
      rows: [],
      error: 'Spreadsheet must contain a header row and at least 1 vendor data row.',
      adjustments,
    };
  }

  return { rows, error: null, adjustments };
}

/**
 * Scan the top rows of a spreadsheet matrix to skip leading Excel title/banner rows
 * and trim completely empty columns so headers align with data rows.
 */
function prepareMatrixStructure(rawMatrix: string[][]) {
  const nonEmptyRows = rawMatrix
    .map((row, idx) => ({
      lineNumber: idx + 1,
      cells: row.map((c) => (c ?? '').toString().trim()),
    }))
    .filter((r) => r.cells.some((c) => c.length > 0));

  if (nonEmptyRows.length < 2) {
    return {
      headers: [] as string[],
      dataRows: [] as Array<{ lineNumber: number; cells: string[] }>,
      structureNotes: [] as string[],
      error: 'Spreadsheet must contain a header row and at least 1 vendor data row.',
    };
  }

  // Score candidate header rows among the first 15 non-empty rows
  const scanLimit = Math.min(15, nonEmptyRows.length - 1);
  let bestHeaderIdx = 0;
  let bestScore = -1;

  for (let r = 0; r < scanLimit; r++) {
    const rowCells = nonEmptyRows[r].cells;
    const matchedFields = new Set<VendorFormField>();
    let nonBlankCells = 0;

    for (const cell of rowCells) {
      if (!cell) continue;
      nonBlankCells++;
      const spec = matchHeaderToField(cell);
      if (spec) matchedFields.add(spec.field);
    }

    // Prefer rows matching more distinct Vendor Form fields (with bonus for name/state/gstin)
    let score = matchedFields.size * 10 + Math.min(nonBlankCells, 5);
    if (matchedFields.has('name')) score += 5;
    if (matchedFields.has('state')) score += 4;
    if (matchedFields.has('gstin')) score += 3;

    if (score > bestScore) {
      bestScore = score;
      bestHeaderIdx = r;
    }
  }

  const structureNotes: string[] = [];
  if (bestHeaderIdx > 0) {
    structureNotes.push(
      `Skipped ${bestHeaderIdx} leading Excel title/banner row(s); detected header at row ${nonEmptyRows[bestHeaderIdx].lineNumber}.`
    );
  }

  const headerRow = nonEmptyRows[bestHeaderIdx];
  const candidateRows = nonEmptyRows.slice(bestHeaderIdx + 1);
  const maxCols = Math.max(
    headerRow.cells.length,
    ...candidateRows.map((r) => r.cells.length)
  );

  // Keep columns that have either a non-empty header OR non-empty data
  const activeColIndices: number[] = [];
  for (let c = 0; c < maxCols; c++) {
    const hasHeader = Boolean(headerRow.cells[c]);
    const hasData = candidateRows.some((r) => Boolean(r.cells[c]));
    if (hasHeader || hasData) {
      activeColIndices.push(c);
    }
  }

  if (activeColIndices.length < maxCols) {
    structureNotes.push(
      `Removed ${maxCols - activeColIndices.length} empty Excel column(s).`
    );
  }

  // Deduplicate display header strings while keeping original header label for matching
  const seenHeaderNames = new Map<string, number>();
  const headers = activeColIndices.map((colIdx, pos) => {
    const rawH = headerRow.cells[colIdx] || `Column ${pos + 1}`;
    const count = seenHeaderNames.get(rawH) || 0;
    seenHeaderNames.set(rawH, count + 1);
    return count === 0 ? rawH : `${rawH} (${count + 1})`;
  });

  // Strip trailing non-vendor Excel summary/metric footer rows (e.g. FITMENT DATE, TOTAL RUNNING HMR)
  const FOOTER_METRIC_LABEL_REGEX =
    /^(fitment\s*(date|hmr)|remove\s*(date|hmr)|total\s*running\s*(hmr|days)|totalrunning\s*days|grand\s*total|sub\s*total|prepared\s*by|approved\s*by|generated\s*(on|by)|summary|total)$/i;
  let endIdx = candidateRows.length;
  while (endIdx > 0) {
    const row = candidateRows[endIdx - 1];
    const mappedCells = activeColIndices.map((colIdx) => row.cells[colIdx] ?? '');
    const nonEmptyPositions = mappedCells
      .map((val, idx) => ({ idx, val }))
      .filter((x) => x.val.length > 0);
    const firstText = nonEmptyPositions[0]?.val || '';
    const isSmallFooterPair =
      nonEmptyPositions.length > 0 &&
      nonEmptyPositions.length <= 2 &&
      nonEmptyPositions.every((x) => x.idx <= 3) &&
      FOOTER_METRIC_LABEL_REGEX.test(cleanSingleLine(firstText));
    if (isSmallFooterPair) {
      endIdx--;
    } else {
      break;
    }
  }

  const trimmedDataRows = candidateRows.slice(0, endIdx);
  if (endIdx < candidateRows.length) {
    structureNotes.push(
      `Removed ${candidateRows.length - endIdx} trailing non-vendor Excel footer/summary row(s).`
    );
  }

  const dataRows = trimmedDataRows.map((r) => ({
    lineNumber: r.lineNumber,
    cells: activeColIndices.map((colIdx) => r.cells[colIdx] ?? ''),
  }));

  return {
    headers,
    dataRows,
    structureNotes,
    error: dataRows.length === 0 ? 'No vendor data rows found beneath the header row.' : null,
  };
}

function buildColumnMappings(
  headers: string[],
  overrides?: Record<number, ColumnMappingTarget>
) {
  const columnMappings: ColumnMappingEntry[] = [];
  const matchedColumns: Array<{ header: string; field: VendorFormField; label: string }> = [];
  const unknownColumns: string[] = [];
  const fieldHeaders = new Map<VendorFormField, string[]>();

  headers.forEach((header, idx) => {
    const override = overrides?.[idx];
    let target: ColumnMappingTarget = 'IGNORE';
    let autoMatched = false;

    if (override !== undefined) {
      target = override;
    } else {
      const spec = matchHeaderToField(header);
      if (spec) {
        target = spec.field;
        autoMatched = true;
      }
    }

    const targetLabel =
      target === 'IGNORE' ? 'Ignored (Not in Vendor Form)' : FIELD_LABEL_BY_ID.get(target) || target;

    columnMappings.push({
      index: idx,
      header,
      target,
      targetLabel,
      autoMatched,
    });

    if (target === 'IGNORE') {
      unknownColumns.push(header);
    } else {
      matchedColumns.push({ header, field: target, label: targetLabel });
      const existing = fieldHeaders.get(target) || [];
      existing.push(header);
      fieldHeaders.set(target, existing);
    }
  });

  const duplicateColumns: Array<{ field: VendorFormField; headers: string[] }> = [];
  for (const [field, hdrs] of Array.from(fieldHeaders.entries())) {
    if (hdrs.length > 1) {
      duplicateColumns.push({ field, headers: hdrs });
    }
  }

  // State column can be derived from GSTIN or Address/Area if mapped, so only flag State missing if ALL of state, gstin, address, and city are missing
  const canInferState =
    fieldHeaders.has('gstin') || fieldHeaders.has('address') || fieldHeaders.has('city');
  const missingRequiredColumns = VENDOR_FORM_SCHEMA.filter((spec) => {
    if (!spec.required) return false;
    if (spec.field === 'state' && !fieldHeaders.has('state') && canInferState) {
      return false;
    }
    return !fieldHeaders.has(spec.field);
  }).map((spec) => ({ field: spec.field, label: spec.label }));

  return {
    columnMappings,
    matchedColumns,
    unknownColumns,
    duplicateColumns,
    missingRequiredColumns,
  };
}

/** Validate & auto-adjust a single vendor record so Excel formatting quirks fit the Vendor Form. */
export function validateAndAdjustVendorFields(
  fields: Partial<Record<VendorFormField, string>>,
  raw: Record<string, string>,
  rowNumber: number,
  csvLineNumber: number,
  seenCodes: Map<string, number>,
  columnCountMismatch = false
): VendorRowValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const adjustments: string[] = [];

  if (columnCountMismatch) {
    errors.push('Row has extra cells that do not align with the header columns.');
  }

  // 1. Name
  const origName = fields.name ?? '';
  const name = cleanSingleLine(origName);
  if (origName && name !== origName.trim()) {
    adjustments.push('Cleaned extra whitespace/line breaks in Company Name.');
  }
  if (!name) {
    errors.push('Legal Business / Company Name is required.');
  } else if (name.length > 200) {
    errors.push('Legal Business / Company Name exceeds 200 characters.');
  }

  // 2. Vendor Code
  const origCode = (fields.code ?? '').trim();
  let code = '';
  if (origCode && !isPlaceholderValue(origCode)) {
    code = origCode.toUpperCase().replace(/[\s/.]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (code !== origCode) {
      adjustments.push(`Code adjusted "${origCode}" → "${code}".`);
    }
    if (!code || !CODE_REGEX.test(code)) {
      errors.push(`Vendor Code "${origCode}" may only contain letters, numbers, "-" or "_".`);
    } else if (code.length > 50) {
      errors.push(`Vendor Code "${code}" exceeds 50 characters.`);
    } else if (seenCodes.has(code)) {
      errors.push(`Duplicate Vendor Code "${code}" (also appears in row ${seenCodes.get(code)}).`);
    } else {
      seenCodes.set(code, rowNumber);
    }
  } else if (origCode) {
    adjustments.push(`Placeholder code "${origCode}" cleared for auto-generation.`);
  }

  // 3. Address & City & Location Inference (used for missing State / 13-char GSTIN state prefix)
  const origAddress = fields.address ?? '';
  const address = isPlaceholderValue(origAddress) ? '' : cleanAddressText(origAddress);
  if (origAddress && address !== origAddress.trim()) {
    adjustments.push('Cleaned line breaks/formatting in Address.');
  }

  const origCity = fields.city ?? '';
  let city = isPlaceholderValue(origCity) ? '' : cleanSingleLine(origCity);

  const locationHint = inferLocationDetails(city || address);
  if (!city && locationHint.city) {
    city = locationHint.city;
    if (address && address.toLowerCase() !== city.toLowerCase()) {
      adjustments.push(`Extracted City "${city}" from Address/Area.`);
    }
  }

  // 4. Registered State + GSTIN (auto-normalize abbreviations/codes OR derive from valid GSTIN or Address/Area!)
  const origGstin = (fields.gstin ?? '').trim();
  let gstin = '';
  let gstinValid = false;
  if (origGstin && !isPlaceholderValue(origGstin)) {
    gstin = origGstin.toUpperCase().replace(/[\s-]+/g, '');
    if (gstin !== origGstin) {
      adjustments.push(`GSTIN normalized "${origGstin}" → "${gstin}".`);
    }
    if (GSTIN_REGEX.test(gstin)) {
      gstinValid = true;
    }
  } else if (origGstin) {
    adjustments.push(`Placeholder GSTIN "${origGstin}" cleared.`);
  }

  const origState = (fields.state ?? '').trim();
  let resolvedState = origState && !isPlaceholderValue(origState) ? resolveIndianState(origState) : null;

  if (!origState || isPlaceholderValue(origState)) {
    if (gstinValid) {
      const derived = STATE_BY_CODE.get(gstin.substring(0, 2));
      if (derived) {
        resolvedState = derived;
        adjustments.push(`State auto-derived from GSTIN (${gstin.substring(0, 2)}) → "${derived.name}".`);
      } else {
        errors.push('Registered State is required for Indian tax compliance.');
      }
    } else if (locationHint.state) {
      resolvedState = locationHint.state;
      adjustments.push(`State inferred from Area/Address → "${locationHint.state.name}".`);
    } else {
      errors.push('Registered State is required for Indian tax compliance.');
    }
  } else if (!resolvedState) {
    errors.push(
      `Registered State "${origState}" does not match any state in the Vendor Form dropdown.`
    );
  } else {
    if (resolvedState.name !== origState) {
      adjustments.push(`State adjusted "${origState}" → "${resolvedState.name}".`);
    }
    if (gstinValid && gstin.substring(0, 2) !== resolvedState.code) {
      errors.push(
        `GSTIN state prefix "${gstin.substring(0, 2)}" does not match Registered State "${resolvedState.name}" (${resolvedState.code}).`
      );
    }
  }

  // Repair 13-character GSTIN missing the leading 2-digit state code when State is known
  if (gstin && !gstinValid) {
    if (GSTIN_NO_STATE_REGEX.test(gstin) && resolvedState) {
      const repaired = `${resolvedState.code}${gstin}`;
      if (GSTIN_REGEX.test(repaired)) {
        adjustments.push(`Prepended state code ${resolvedState.code} to 13-char GSTIN → "${repaired}".`);
        gstin = repaired;
        gstinValid = true;
      }
    }
    if (!gstinValid) {
      errors.push(
        `GSTIN "${gstin}" is invalid. Expected 15-character format (e.g. 27AABCT3518Q1ZV).`
      );
    }
  }

  // 5. PAN (clean, verify against GSTIN, or auto-extract from GSTIN)
  const origPan = (fields.pan ?? '').trim();
  let pan = '';
  if (origPan && !isPlaceholderValue(origPan)) {
    pan = origPan.toUpperCase().replace(/[\s-]+/g, '');
    if (pan !== origPan) {
      adjustments.push(`PAN normalized "${origPan}" → "${pan}".`);
    }
    if (!PAN_REGEX.test(pan)) {
      errors.push(`PAN "${pan}" is invalid. Expected 10-character format (e.g. AABCT3518Q).`);
    } else if (gstinValid && pan !== gstin.substring(2, 12)) {
      errors.push(
        `PAN "${pan}" does not match the PAN embedded in GSTIN (${gstin.substring(2, 12)}).`
      );
    }
  } else if (gstinValid) {
    pan = gstin.substring(2, 12);
    adjustments.push(`PAN auto-extracted from GSTIN → "${pan}".`);
  } else if (origPan) {
    adjustments.push(`Placeholder PAN "${origPan}" cleared.`);
  }

  // 6. Contact Person & Email (extract display-name <email> if multiple or angle-bracketed)
  const origContact = fields.contact_person ?? '';
  let contactPerson = isPlaceholderValue(origContact) ? '' : cleanSingleLine(origContact);

  const origEmail = (fields.email ?? '').trim();
  let email = '';
  if (origEmail && !isPlaceholderValue(origEmail)) {
    const tokens = origEmail
      .split(/[;,\r\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    let pickedEmail = '';
    let pickedDisplayName = '';

    for (const token of tokens) {
      const bracketMatch = token.match(/^(.*?)<([^<>@\s]+@[^<>@\s]+)>$/);
      const candidateRaw = bracketMatch ? bracketMatch[2] : token;
      const candidateEmail = candidateRaw
        .replace(/^mailto:/i, '')
        .replace(/\s*@\s*/g, '@')
        .replace(/\s*\.\s*/g, '.')
        .trim()
        .toLowerCase();
      if (EMAIL_REGEX.test(candidateEmail)) {
        pickedEmail = candidateEmail;
        if (bracketMatch && bracketMatch[1].trim()) {
          pickedDisplayName = cleanSingleLine(bracketMatch[1]);
        }
        break;
      }
    }

    email = pickedEmail || cleanSingleLine(origEmail).replace(/^mailto:/i, '').toLowerCase();
    if (email !== origEmail) {
      adjustments.push(`Email adjusted → "${email}".`);
    }
    if (!contactPerson && pickedDisplayName) {
      contactPerson = pickedDisplayName;
      adjustments.push(`Contact Person extracted from email → "${contactPerson}".`);
    }
    if (!EMAIL_REGEX.test(email)) {
      errors.push(`Email "${origEmail}" is not a valid email address.`);
    }
  } else if (origEmail) {
    adjustments.push(`Placeholder Email "${origEmail}" cleared.`);
  }

  // 8. Phone
  const origPhone = (fields.phone ?? '').trim();
  let phone = '';
  if (origPhone && !isPlaceholderValue(origPhone)) {
    let cleanedPhone = origPhone
      .replace(/^(ph|phone|mob|mobile|tel|contact)\s*[:.-]?\s*/i, '')
      .replace(/[\r\n]+/g, ' ')
      .trim();
    // If multiple numbers separated by / or , or ; exceed 15 digits combined, take primary number
    const allDigits = cleanedPhone.replace(/\D/g, '');
    if (allDigits.length > 15 && /[/,;]/.test(cleanedPhone)) {
      const parts = cleanedPhone.split(/[/,;]+/).map((p) => p.trim()).filter(Boolean);
      const bestPart = parts.find((p) => {
        const d = p.replace(/\D/g, '').length;
        return d >= 7 && d <= 15;
      });
      if (bestPart) cleanedPhone = bestPart;
    }
    phone = cleanedPhone;
    if (phone !== origPhone) {
      adjustments.push(`Phone adjusted "${origPhone}" → "${phone}".`);
    }
    const digits = phone.replace(/\D/g, '');
    if (!/^[+\d\s\-().]+$/.test(phone) || digits.length < 7 || digits.length > 15) {
      errors.push(`Phone "${origPhone}" must be a valid phone number (7–15 digits).`);
    }
  } else if (origPhone) {
    adjustments.push(`Placeholder Phone "${origPhone}" cleared.`);
  }

  // 9. Payment Terms
  const origTerms = (fields.payment_terms ?? '').trim();
  let paymentTerms = 'Net 30 Days';
  if (origTerms && !isPlaceholderValue(origTerms)) {
    const resolvedTerms = resolvePaymentTerms(origTerms);
    if (!resolvedTerms) {
      errors.push(
        `Payment Terms "${origTerms}" does not match Vendor Form options (${PAYMENT_TERMS_OPTIONS.join(', ')}).`
      );
    } else {
      paymentTerms = resolvedTerms;
      if (paymentTerms !== origTerms) {
        adjustments.push(`Payment Terms adjusted "${origTerms}" → "${paymentTerms}".`);
      }
    }
  } else if (origTerms) {
    adjustments.push(`Placeholder Payment Terms "${origTerms}" defaulted to "Net 30 Days".`);
  }

  // 10. Currency
  const origCurrency = (fields.currency ?? '').trim();
  let currency = 'INR';
  if (origCurrency && !isPlaceholderValue(origCurrency)) {
    const aliasCurr = CURRENCY_ALIASES[origCurrency.toLowerCase()];
    currency = aliasCurr || origCurrency.toUpperCase();
    if (currency !== origCurrency) {
      adjustments.push(`Currency adjusted "${origCurrency}" → "${currency}".`);
    }
    if (!CURRENCY_REGEX.test(currency)) {
      errors.push(`Currency "${origCurrency}" must be a 3-letter ISO code (e.g. INR, USD).`);
    }
  }

  // 11. Status
  const origStatus = (fields.status ?? '').trim();
  let status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE';
  if (origStatus && !isPlaceholderValue(origStatus)) {
    const resolvedStatus = STATUS_ALIASES[origStatus.toLowerCase()];
    if (!resolvedStatus) {
      errors.push(`Status "${origStatus}" must be ACTIVE or INACTIVE.`);
    } else {
      status = resolvedStatus;
      if (status !== origStatus) {
        adjustments.push(`Status adjusted "${origStatus}" → "${status}".`);
      }
    }
  }

  return {
    rowNumber,
    csvLineNumber,
    raw,
    normalized: {
      code,
      name,
      gstin,
      pan,
      state: resolvedState ? resolvedState.name : origState,
      address,
      city,
      contact_person: contactPerson,
      phone,
      email,
      payment_terms: paymentTerms,
      currency,
      status,
      site: cleanSingleLine(fields.site ?? ''),
    },
    errors,
    warnings,
    adjustments,
    isValid: errors.length === 0,
  };
}

/** Validate & auto-adjust a 2D spreadsheet matrix (e.g. from .xlsx or .csv) against the Vendor Form. */
export function validateVendorMatrix(
  rawMatrix: string[][],
  options?: {
    columnMappingOverrides?: Record<number, ColumnMappingTarget>;
    rowFieldOverrides?: Record<number, Partial<Record<VendorFormField, string>>>;
    initialAdjustments?: string[];
  }
): VendorCsvValidationResult {
  const prepared = prepareMatrixStructure(rawMatrix);
  if (prepared.error) {
    return {
      isFormatValid: false,
      fileError: prepared.error,
      headers: [],
      columnMappings: [],
      matchedColumns: [],
      missingRequiredColumns: VENDOR_FORM_SCHEMA.filter((s) => s.required).map((s) => ({
        field: s.field,
        label: s.label,
      })),
      unknownColumns: [],
      duplicateColumns: [],
      structureAdjustments: [...(options?.initialAdjustments || []), ...prepared.structureNotes],
      totalAdjustmentsCount: 0,
      rows: [],
      validRowCount: 0,
      invalidRowCount: 0,
    };
  }

  const schemaCheck = buildColumnMappings(prepared.headers, options?.columnMappingOverrides);
  const structureAdjustments = [
    ...(options?.initialAdjustments || []),
    ...prepared.structureNotes,
  ];
  if (schemaCheck.unknownColumns.length > 0) {
    structureAdjustments.push(
      `Ignored ${schemaCheck.unknownColumns.length} extra spreadsheet column(s) not in Vendor Form: ${schemaCheck.unknownColumns.join(', ')}.`
    );
  }

  const seenCodes = new Map<string, number>();
  const validatedRows: VendorRowValidation[] = [];

  prepared.dataRows.forEach((dataRow, idx) => {
    const rowNumber = idx + 1;
    const rawObj: Record<string, string> = {};
    const fieldValues: Partial<Record<VendorFormField, string>> = {};

    prepared.headers.forEach((h, colIdx) => {
      const cellVal = dataRow.cells[colIdx] ?? '';
      rawObj[h] = cellVal;
      const mapping = schemaCheck.columnMappings[colIdx];
      if (mapping && mapping.target !== 'IGNORE' && fieldValues[mapping.target] === undefined) {
        fieldValues[mapping.target] = cellVal;
      }
    });

    const manualOverrides = options?.rowFieldOverrides?.[rowNumber];
    if (manualOverrides) {
      for (const [field, val] of Object.entries(manualOverrides)) {
        if (val !== undefined) {
          fieldValues[field as VendorFormField] = val;
        }
      }
    }

    const colMismatch = dataRow.cells.length > prepared.headers.length;
    validatedRows.push(
      validateAndAdjustVendorFields(
        fieldValues,
        rawObj,
        rowNumber,
        dataRow.lineNumber,
        seenCodes,
        colMismatch
      )
    );
  });

  const validRowCount = validatedRows.filter((r) => r.isValid).length;
  const invalidRowCount = validatedRows.length - validRowCount;
  const rowAdjustmentsCount = validatedRows.reduce((acc, r) => acc + r.adjustments.length, 0);

  const isFormatValid =
    schemaCheck.missingRequiredColumns.length === 0 &&
    schemaCheck.duplicateColumns.length === 0 &&
    validatedRows.length > 0 &&
    invalidRowCount === 0;

  return {
    isFormatValid,
    fileError: null,
    headers: prepared.headers,
    columnMappings: schemaCheck.columnMappings,
    matchedColumns: schemaCheck.matchedColumns,
    missingRequiredColumns: schemaCheck.missingRequiredColumns,
    unknownColumns: schemaCheck.unknownColumns,
    duplicateColumns: schemaCheck.duplicateColumns,
    structureAdjustments,
    totalAdjustmentsCount: structureAdjustments.length + rowAdjustmentsCount,
    rows: validatedRows,
    validRowCount,
    invalidRowCount,
  };
}

/** Parse, auto-adjust, and validate an entire CSV/TSV/semicolon text string against the Vendor Form. */
export function validateVendorCsv(
  csvText: string,
  options?: { columnMappingOverrides?: Record<number, ColumnMappingTarget> }
): VendorCsvValidationResult {
  const { rows: parsedRows, error: parseError, adjustments } = parseCsvRows(csvText);
  if (parseError) {
    return {
      isFormatValid: false,
      fileError: parseError,
      headers: [],
      columnMappings: [],
      matchedColumns: [],
      missingRequiredColumns: VENDOR_FORM_SCHEMA.filter((s) => s.required).map((s) => ({
        field: s.field,
        label: s.label,
      })),
      unknownColumns: [],
      duplicateColumns: [],
      structureAdjustments: adjustments,
      totalAdjustmentsCount: adjustments.length,
      rows: [],
      validRowCount: 0,
      invalidRowCount: 0,
    };
  }

  return validateVendorMatrix(parsedRows, {
    columnMappingOverrides: options?.columnMappingOverrides,
    initialAdjustments: adjustments,
  });
}

/** Validate & auto-adjust an array of pre-parsed vendor row objects (used by bulk-import API). */
export function validateVendorPayloadRows(
  rawRows: Record<string, unknown>[]
): VendorCsvValidationResult {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    return {
      isFormatValid: false,
      fileError: 'Array of vendor records is required.',
      headers: [],
      columnMappings: [],
      matchedColumns: [],
      missingRequiredColumns: VENDOR_FORM_SCHEMA.filter((s) => s.required).map((s) => ({
        field: s.field,
        label: s.label,
      })),
      unknownColumns: [],
      duplicateColumns: [],
      structureAdjustments: [],
      totalAdjustmentsCount: 0,
      rows: [],
      validRowCount: 0,
      invalidRowCount: 0,
    };
  }

  const headerSet = new Set<string>();
  for (const row of rawRows) {
    if (row && typeof row === 'object') {
      for (const k of Object.keys(row)) {
        headerSet.add(k);
      }
    }
  }

  const headers = Array.from(headerSet);
  const matrix: string[][] = [
    headers,
    ...rawRows.map((row) =>
      headers.map((h) => {
        const val = row && typeof row === 'object' ? row[h] : '';
        return val === null || val === undefined ? '' : String(val);
      })
    ),
  ];

  return validateVendorMatrix(matrix);
}

/** Export adjusted vendor rows as a clean CSV matching the Vendor Form 1:1. */
export function buildAdjustedVendorCsv(rows: VendorRowValidation[]): string {
  const headers = [
    'Legal Business / Company Name',
    'Vendor Code',
    'GSTIN',
    'PAN',
    'Registered State',
    'Registered Address / Plant',
    'City / District',
    'Primary Contact Person',
    'Phone / Mobile',
    'Email Address',
    'Standard Payment Terms',
    'Currency',
    'Status',
  ];

  const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;

  const lines = rows.map((r) => {
    const n = r.normalized;
    return [
      n.name,
      n.code,
      n.gstin,
      n.pan,
      n.state,
      n.address,
      n.city,
      n.contact_person,
      n.phone,
      n.email,
      n.payment_terms,
      n.currency,
      n.status,
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.map(escapeCsv).join(','), ...lines].join('\n');
}

/** Build a sample CSV template whose columns and values fit the Vendor Form 1:1. */
export function buildVendorTemplateCsv(): string {
  const headers = [
    'Legal Business / Company Name',
    'Vendor Code',
    'GSTIN',
    'PAN',
    'Registered State',
    'Registered Address / Plant',
    'City / District',
    'Primary Contact Person',
    'Phone / Mobile',
    'Email Address',
    'Standard Payment Terms',
    'Currency',
    'Status',
  ];

  const sampleRows = [
    [
      'Tata Steel BSL Ltd',
      'VND-0101',
      '27AABCT3518Q1ZV',
      'AABCT3518Q',
      'Maharashtra',
      'Plot 14, MIDC Industrial Area, Chakan',
      'Pune',
      'Rajesh Sharma',
      '+91 98230 12345',
      'sales@tatasteel.com',
      'Net 30 Days',
      'INR',
      'ACTIVE',
    ],
    [
      'Bharat Forge Components Pvt Ltd',
      '',
      '24AAACB1234F1Z5',
      '',
      'Gujarat',
      'Survey 45, GIDC Phase II',
      'Ahmedabad',
      'Anita Desai',
      '9898011223',
      'procurement@bharatforge.in',
      'Net 45 Days',
      'INR',
      'ACTIVE',
    ],
  ];

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  return [headers.map(escapeCsv).join(','), ...sampleRows.map((r) => r.map(escapeCsv).join(','))].join(
    '\n'
  );
}
