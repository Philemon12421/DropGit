export type PlatformType = 'github' | 'gitlab' | 'bitbucket' | 'direct' | 'unknown';

export type TargetType = 'repo' | 'tree' | 'blob' | 'direct_file' | 'release';

export interface FileItem {
  path: string;           // Full relative path inside repo (e.g. "src/components/Button.tsx")
  name: string;           // "Button.tsx"
  type: 'file' | 'dir';
  size?: number;          // in bytes
  sha?: string;
  downloadUrl?: string;   // direct raw download URL if known
  mode?: string;
}

export interface AnalyzedRepoInfo {
  platform: PlatformType;
  targetType: TargetType;
  originalUrl: string;
  owner: string;
  repo: string;
  branch: string;
  subpath: string;        // subfolder or file path requested
  description?: string;
  stars?: number;
  forks?: number;
  defaultBranch?: string;
  isPrivate?: boolean;
  totalFiles: number;
  totalFolders: number;
  totalSize?: number;
  files: FileItem[];
  suggestedFilename: string;
  downloadDirectUrl?: string;
}

export interface DirectFileInfo {
  platform: 'direct';
  targetType: 'direct_file';
  originalUrl: string;
  filename: string;
  contentType: string;
  size?: number;
  downloadUrl: string;
}

export type AnalysisResult =
  | { success: true; data: AnalyzedRepoInfo | DirectFileInfo }
  | { success: false; error: string; rateLimited?: boolean };

export interface DownloadProgressState {
  status: 'idle' | 'preparing' | 'fetching' | 'zipping' | 'completed' | 'error';
  currentFile?: string;
  filesProcessed: number;
  totalFiles: number;
  bytesProcessed: number;
  totalBytes?: number;
  percentage: number;
  error?: string;
  archiveName?: string;
  downloadBlobUrl?: string;
}

export interface HistoryItem {
  id: string;
  url: string;
  title: string;
  platform: PlatformType;
  type: TargetType;
  filename: string;
  timestamp: number;
  fileCount: number;
  size?: number;
}

export interface GitHubAchievement {
  id: string;
  name: string;
  description: string;
  tier?: 'bronze' | 'silver' | 'gold';
  icon: string;
}

export interface GitHubUserRepo {
  id: number;
  name: string;
  fullName: string;
  description?: string;
  htmlUrl: string;
  stars: number;
  forks: number;
  language?: string;
  updatedAt: string;
  defaultBranch: string;
  isFork: boolean;
}

export interface GitHubUserCommitEvent {
  id: string;
  type: string;
  repoName: string;
  repoUrl: string;
  createdAt: string;
  message?: string;
  sha?: string;
}

export interface GitHubUserProfile {
  login: string;
  id: number;
  avatarUrl: string;
  htmlUrl: string;
  name?: string;
  company?: string;
  blog?: string;
  location?: string;
  email?: string;
  hireable?: boolean;
  bio?: string;
  twitterUsername?: string;
  publicRepos: number;
  publicGists: number;
  followers: number;
  following: number;
  createdAt: string;
  updatedAt: string;
  accountType: 'User' | 'Organization';
  totalStars: number;
  accountAgeYears: number;
  topLanguages: { language: string; count: number }[];
  achievements: GitHubAchievement[];
  topRepos: GitHubUserRepo[];
  recentEvents: GitHubUserCommitEvent[];
}

export interface GitHubMatchedUser {
  login: string;
  id: number;
  avatarUrl: string;
  htmlUrl: string;
  type: string;
}

export interface UserCheckResponse {
  success: boolean;
  exists: boolean;
  username: string;
  profile?: GitHubUserProfile;
  matchingUsers?: GitHubMatchedUser[];
  error?: string;
}



// ───────────────────────── App tabs ─────────────────────────
export type AppTab = 'downloader' | 'user-checker' | 'recap' | 'leaderboards' | 'link-preview';

// ───────────────────────── Nearby usernames ─────────────────────────
export interface NearbyUser {
  login: string;
  id: number;
  avatarUrl: string;
  htmlUrl: string;
  type: string;
}

// ───────────────────────── Year recap ─────────────────────────
export interface RecapDay {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface RecapRepo {
  name: string;
  htmlUrl: string;
  description?: string;
  stars: number;
  forks: number;
  language?: string;
  /** Bytes of code per language; missing when it could not be fetched. */
  languages?: Record<string, number>;
  createdAt: string;
  pushedAt?: string;
  isFork: boolean;
}

export interface RecapRawData {
  success: boolean;
  error?: string;
  year: number;
  profile?: {
    login: string;
    name: string;
    avatarUrl: string;
    htmlUrl: string;
    bio?: string;
    followers: number;
    following: number;
    publicRepos: number;
    createdAt: string;
  };
  days: RecapDay[];
  daysSource: 'github' | 'heatmap-api' | 'none';
  repos: RecapRepo[];
  prsOpened?: number;
  prsMerged?: number;
  commits?: number;
}

export interface RecapStats {
  login: string;
  name: string;
  avatarUrl: string;
  year: number;
  total: number;
  activeDays: number;
  daysInRange: number;
  activePercent: number;
  longestStreak: { length: number; start?: string; end?: string };
  currentStreak: number;
  busiestDay?: { date: string; count: number };
  monthly: number[]; // 12 entries
  busiestMonth: number; // 0-11, -1 when no data
  weekday: number[]; // Mon..Sun totals
  busiestWeekday: number; // 0 = Mon … 6 = Sun
  weekendShare: number; // 0..1
  avgPerActiveDay: number;
  languages: { language: string; count: number; share: number }[]; // share = % of this year's code mix
  topRepos: RecapRepo[];
  newRepos: number;
  starsOnTopRepos: number;
  prsOpened?: number;
  prsMerged?: number;
  commits?: number;
  followers: number;
  persona: { title: string; blurb: string };
  levels: number[][]; // [week][weekday] 0..4 for heatmap (Mon-first)
  hasPublicData: boolean;
}

// ───────────────────────── Leaderboards ─────────────────────────
export interface LeaderboardEntry {
  rank: number;
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
  location?: string;
  followers: number;
  commits: number;
  accountAgeYears: number;
}

export interface LeaderboardResponse {
  success: boolean;
  error?: string;
  code?: 'NO_TOKEN' | 'UPSTREAM' | 'BAD_REQUEST';
  scope?: string; // country code or 'world'
  label?: string;
  generatedAt?: string;
  windows?: { half: { from: string; to: string }; year: { from: string; to: string } };
  criteria?: { minFollowers: number; minAccountAgeYears: number };
  poolSize?: number;
  diag?: { profilesScanned: number; inCountry: number; commitCountsLoaded: number; reachedBar: number; ranOutOfTime: boolean; elapsedMs: number };
  half?: LeaderboardEntry[];
  year?: LeaderboardEntry[];
}

// ───────────────────────── Link preview ─────────────────────────
export interface LinkPreviewData {
  url: string;
  finalUrl: string;
  host: string;
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
  favicon?: string;
  themeColor?: string;
  status: number;
  embeddable: boolean;
  embedBlockedReason?: string;
  /** Where the data came from: our API, a public metadata API, or just the URL itself. */
  source?: 'server' | 'microlink' | 'basic';
}

export interface LinkPreviewResponse {
  success: boolean;
  error?: string;
  data?: LinkPreviewData;
}

// ───────────────────────── Your rank ─────────────────────────
export type RankPlacement =
  | { available: false }
  | {
      available: true;
      listSize: number;
      /** null when the account is not inside the list */
      rank: number | null;
      commitsToNext: number;
      nextLogin: string | null;
      nextRank: number | null;
      commitsToEnter: number;
      leaderCommits: number;
    };

export interface RankWindow {
  commits: number;
}

export interface RankResponse {
  success: boolean;
  error?: string;
  code?: string;
  user?: { login: string; name: string; avatarUrl: string; htmlUrl: string; location: string | null; followers: number };
  country?: { code: string; name: string; detected: boolean } | null;
  minFollowers?: number;
  maxCommits?: number;
  eligible?: boolean;
  reason?: string | null;
  year?: RankWindow;
  half?: RankWindow;
  generatedAt?: string;
}
