export type StaffRole = 'emergency_control' | 'relief_staff';

export type AppRouteView =
  | 'landing'
  | 'public'
  | 'emergency_control'
  | 'relief_centre';

export interface StaffProfile {
  id: string;
  email: string | null;
  role: StaffRole;
  assignedCentreId: string | null;
}

export interface AuthSessionState {
  status: 'loading' | 'unauthenticated' | 'authenticated' | 'unauthorized';
  userId: string | null;
  email: string | null;
  profile: StaffProfile | null;
  errorMessage: string | null;
}

export interface ReliefCentrePrivateNote {
  centreId: string;
  internalShiftNotes: string;
  staffHeadcount: number;
  updatedAt: string;
}
