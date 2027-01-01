/** Why a search could only use free and saved prices. */
export interface LimitReached {
  /** The visitor's own daily limit, their network's, or the whole site's for the month. */
  scope: 'person' | 'network' | 'site';
  /** When full search is back, as an ISO time, if we know. */
  resetsAt?: string;
  signedIn: boolean;
}
