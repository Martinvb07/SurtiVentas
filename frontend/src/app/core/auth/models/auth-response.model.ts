import { User } from './user.model';

/**
 * After the password. With two-step verification on, the first answer only
 * carries {@code twoFactorRequired} and a 5-minute {@code challenge}.
 */
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
  twoFactorRequired?: boolean;
  challenge?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}
