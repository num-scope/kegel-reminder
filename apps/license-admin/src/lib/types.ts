export type LicensePayload = {
  product: string;
  keyId: string;
  licenseId: string;
  email: string | null;
  plan: string;
  issuedAt: number;
  expiresAt: number | null;
  machineCode: string;
};

export type LicenseRecord = {
  id: string;
  licenseId: string;
  keyId: string;
  email: string;
  machineCode: string;
  plan: string;
  issuedAt: number;
  expiresAt: number | null;
  licenseKey: string;
  note: string;
  createdAt: number;
};

export type RecordsPage = {
  records: LicenseRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type KeyFile = {
  id: string;
  keyId: string;
  privateFile: string;
  publicFile: string;
  publicKeyB64: string;
  active: boolean;
  builtIn: boolean;
  createdAt: number;
};

export type PublicKey = {
  id: string;
  value: string;
};

export type Bootstrap = {
  defaults: { licenseId: string; keyId: string };
  paths: {
    root: string;
    keyDir: string;
    keyStoreDir: string;
    databasePath: string;
    defaultPrivatePath: string;
    defaultPublicPath: string;
    appLicenseSource: string;
    frontendDist: string;
  };
  keys: { files: KeyFile[]; publicKeys: PublicKey[] };
  records: LicenseRecord[];
};

export type GenerateResult = {
  key: string;
  payload: LicensePayload;
  record: LicenseRecord;
};

export type AnalyticsSummary = {
  total: number;
  lifetime: number;
  limited: number;
  expired: number;
  expiringIn7Days: number;
  expiringIn30Days: number;
  createdThisMonth: number;
};

export type TimelinePoint = {
  date: string;
  count: number;
};

export type KeyUsage = {
  keyId: string;
  count: number;
};

export type Analytics = {
  summary: AnalyticsSummary;
  timeline: TimelinePoint[];
  keyUsage: KeyUsage[];
  expiring: LicenseRecord[];
  recentRecords: LicenseRecord[];
};

export type IssueForm = {
  email: string;
  machineCode: string;
  expiresAt: string;
  note: string;
};

export type AdminUser = {
  id: string;
  email: string;
  username: string;
  role: string;
  active: boolean;
  lastLoginAt: number | null;
  createdAt: number;
};

export type AuthStatus = {
  setupRequired: boolean;
  authenticated: boolean;
  user?: AdminUser;
};

export type LoginResult = {
  token: string;
  user: AdminUser;
};
