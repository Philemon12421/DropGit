import React, { useEffect, useState } from 'react';
import { Users, ExternalLink } from 'lucide-react';
import { fetchNearbyUsers } from '../../services/nearbyUsers.ts';
import type { NearbyUser } from '../../types/index.ts';

interface NearbyUsersProps {
  username: string;
  onSelect: (login: string) => void;
}

/** 20 accounts with the usernames closest to the one just inspected. */
export const NearbyUsers: React.FC<NearbyUsersProps> = ({ username, onSelect }) => {
  const [users, setUsers] = useState<NearbyUser[] | null>(null);

  useEffect(() => {
    let alive = true;
    setUsers(null);
    fetchNearbyUsers(username, 20).then((u) => alive && setUsers(u));
    return () => { alive = false; };
  }, [username]);

  if (users && users.length === 0) return null;

  return (
    <section
      aria-label={`Usernames near @${username}`}
      className="glass-panel rounded-2xl p-4 sm:p-6 border border-black/10 dark:border-white/10 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <h4 className="text-sm sm:text-base font-bold tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-neutral-500" />
          <span>Usernames near @{username}</span>
          {users && <span className="text-xs font-medium text-neutral-400">({users.length})</span>}
        </h4>
        <span className="text-[11px] text-neutral-400 hidden sm:inline">Tap one to inspect it</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
        {users === null
          ? Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-[52px] rounded-xl bg-black/5 dark:bg-white/5 animate-pulse" />
            ))
          : users.map((u) => (
              <div
                key={u.id}
                className="group relative flex items-center gap-2 p-2 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/10 hover:border-black/20 dark:hover:border-white/20 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelect(u.login)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left min-h-[40px]"
                >
                  <img
                    src={`${u.avatarUrl}${u.avatarUrl.includes('?') ? '&' : '?'}s=72`}
                    alt=""
                    loading="lazy"
                    width={32}
                    height={32}
                    className="w-8 h-8 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/20 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-neutral-900 dark:text-white truncate group-hover:underline">@{u.login}</span>
                    <span className="block text-[10px] text-neutral-400 capitalize">{u.type}</span>
                  </span>
                </button>
                <a
                  href={u.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open @${u.login} on GitHub`}
                  className="p-1.5 text-neutral-400 hover:text-neutral-900 dark:hover:text-white shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
      </div>
    </section>
  );
};
