export type Sex = 'MALE' | 'FEMALE' | 'UNKNOWN';
export type VerificationStatus = 'DRAFT' | 'PENDING' | 'VERIFIED' | 'REJECTED';
export type Visibility = 'PRIVATE' | 'PUBLIC';
export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
  /** Address of the profile photo, or null to show initials. */
  avatarUrl?: string | null;
  loftName?: string | null;
  location?: string | null;
  bio?: string | null;
  website?: string | null;
};
export type BirdSummary = {
  id: string;
  name: string;
  ringNumber: string;
  ringAuthority?: string | null;
  sex: Sex;
  color?: string | null;
  pattern?: string | null;
  country?: string | null;
  region?: string | null;
  breed?: string | null;
  bloodline?: string | null;
  loft?: string | null;
  birthYear?: number | null;
  verificationStatus: VerificationStatus;
  visibility: Visibility;
  species?: { id: string; name: string; scientificName: string };
  images?: { id: string; alt?: string | null; isPrimary?: boolean }[];
  fatherId?: string | null;
  motherId?: string | null;
  ownerId?: string | null;
};
export type BirdDetail = BirdSummary & {
  notes?: string | null;
  hatchDate?: string | null;
  breeder?: string | null;
  aliases?: { id: string; name: string }[];
  father?: BirdSummary | null;
  mother?: BirdSummary | null;
  genotypes?: {
    id: string;
    ruleKey: string;
    genotype: string;
    evidence?: string | null;
    verified: boolean;
  }[];
  raceResults?: {
    id: string;
    eventName: string;
    distanceKm?: number | null;
    position?: number | null;
    totalEntrants?: number | null;
    date?: string | null;
    notes?: string | null;
  }[];
  sources?: {
    id: string;
    fileName: string;
    page: number;
    sourceNote?: string | null;
    verified: boolean;
  }[];
  owner?: { id: string; name: string } | null;
  images?: { id: string; alt?: string | null; isPrimary: boolean }[];
};
export type PedigreeNode = BirdSummary & {
  generation: number;
  fatherId?: string | null;
  motherId?: string | null;
  hasHiddenAncestors: boolean;
  notes?: string | null;
};
export type PedigreeResponse = {
  rootId: string;
  depth: number;
  nodes: PedigreeNode[];
  repeatedIds: string[];
};
export type GeneticsOutcome = {
  sex: 'MALE' | 'FEMALE';
  genotype: string;
  phenotype: string;
  probability: number;
  carrier: boolean;
};
export type GeneticsResult = {
  status: 'calculated' | 'insufficient';
  ruleKey: string;
  title: string;
  assumptions: string[];
  sources: { title: string; url: string }[];
  reasons?: string[];
  outcomes: GeneticsOutcome[];
};
export type Paginated<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export * from './pedigree.js';
