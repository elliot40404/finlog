import { request } from './network.js';

export interface UserMetadata {
  categories: string[];
  tags: string[];
  recentIds: string[];
}

let cachedMeta: UserMetadata = {
  categories: [],
  tags: [],
  recentIds: [],
};

export async function fetchUserMetadata(): Promise<UserMetadata> {
  try {
    const meta = (await request('/meta/user')) as UserMetadata;
    cachedMeta = meta;
    return meta;
  } catch {
    return cachedMeta;
  }
}

export function getCachedMetadata(): UserMetadata {
  return cachedMeta;
}
