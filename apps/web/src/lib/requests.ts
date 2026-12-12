export type BirdRequestStatus = 'OPEN' | 'IN_REVIEW' | 'ADDED' | 'DECLINED';

export type BirdRequest = {
  id: string;
  birdName: string;
  ringNumber: string | null;
  details: string | null;
  status: BirdRequestStatus;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminBirdRequest = BirdRequest & {
  contactName: string | null;
  contactEmail: string | null;
  source: 'FORM' | 'ASSISTANT';
  user: { name: string; email: string } | null;
};

export const REQUEST_STATUSES: BirdRequestStatus[] = ['OPEN', 'IN_REVIEW', 'ADDED', 'DECLINED'];

export const requestStatusText: Record<BirdRequestStatus, string> = {
  OPEN: 'Received',
  IN_REVIEW: 'In review',
  ADDED: 'Added',
  DECLINED: 'Declined',
};
