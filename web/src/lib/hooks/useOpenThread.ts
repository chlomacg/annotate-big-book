import { createContext } from 'react';
import type { PostData } from '@/components/Post';

/** Opens a post with its replies. Null where there's nowhere to open it, so no button is offered. */
export const OpenThread = createContext<((post: PostData) => void) | null>(null);
