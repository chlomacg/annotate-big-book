import type { PortableTextBlock } from '@portabletext/editor';
import { Link } from 'react-router-dom';
import { profilePath } from '@/lib/paths';
import { PortableText, type PortableTextComponents } from '@portabletext/react';
import { authClient } from '@/lib/backend';
import { PostMenu, type PostChange } from './PostMenu';
import { PostTimestamp } from './PostTimestamp';
import ProfilePicture from './ProfilePicture';
import { TimelineQuote } from './timeline/TimelineQuote';
import { CUSTOM_QUOTE_TYPE, LINK_TYPE, QUOTE_TYPE } from '@/lib/post-editor/post';
import { parseLink } from '@/lib/post-editor/link';
import { CustomQuote } from './post-editor/CustomQuote';
import { indentStyle } from '@/lib/post-editor/indent';
import { LIST_NAMES, LIST_TAB, listStyleType } from '@/lib/post-editor/list';
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Collapsible } from './Collapsible';
import { OpenThread } from '@/lib/hooks/useOpenThread';

export function Post({
  postData,
  onEdited,
  onDeleted,
}: {
  postData: PostData;
  /** For a post that isn't from a query, which would show the change by itself. */
  onEdited?: (change: PostChange) => void;
  onDeleted?: () => void;
}) {
  const mine = authClient.useSession().data?.user.id === postData.author_id;
  return (
    <div className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
      {/* The name beside it is the link keyboards and screen readers use. */}
      <Link to={profilePath(postData.author_handle)} aria-hidden tabIndex={-1}>
        <ProfilePicture userId={postData.author_id} />
      </Link>
      <div className="flex flex-row justify-between gap-2">
        <Link
          to={profilePath(postData.author_handle)}
          className="flex min-w-0 flex-col justify-center gap-1 wrap-anywhere hover:underline"
        >
          <span className="text-sm font-bold">{postData.author_display_name}</span>
          <span className="text-xs text-muted-foreground">@{postData.author_handle}</span>
        </Link>
        <div className="flex items-start gap-2">
          <PostTimestamp time={postData.created_at} edited={!!postData.edited_at} />
          <PostMenu post={postData} mine={mine} onEdited={onEdited} onDeleted={onDeleted} />
        </div>
      </div>
      {/* Phones have no width to spare for an indent beside the profile picture. */}
      <div className="col-span-2 mt-2 min-w-0 wrap-anywhere sm:col-span-1 sm:col-start-2">
        {postData.reply_to_handle && (
          <p className="mb-1 text-sm text-muted-foreground">
            Replying to{' '}
            <Link to={profilePath(postData.reply_to_handle)} className="underline">
              @{postData.reply_to_handle}
            </Link>
          </p>
        )}
        <Collapsible>
          <PortableText value={postData.content} components={components} />
        </Collapsible>
      </div>
      {postData.quoted_post_id && (
        <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2">
          <Collapsible>
            <QuotedPost post={postData.quoted} />
          </Collapsible>
        </div>
      )}
    </div>
  );
}

/** The post inside a quote post. Null means it can't be shown to this viewer. */
export function QuotedPost({ post }: { post: PostData | null | undefined }) {
  const openThread = useContext(OpenThread);
  // Otherwise a visible button would promise more than is already shown here.
  const hasContext = !!(post?.reply_to_handle || post?.has_replies || post?.quoted_post_id);

  if (!post) {
    return (
      <p className="my-2 rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground">
        {post === null ? 'The quoted post isn’t available.' : 'Quotes another post.'}
      </p>
    );
  }
  return (
    <section
      aria-label={`Quoted post by ${post.author_display_name}`}
      className={`my-2 rounded-lg border border-input p-3 ${openThread ? 'cursor-pointer hover:bg-muted/50' : ''}`}
      onClick={
        openThread
          ? (event) => {
              // Links, book quotes and their viewer keep their own clicks, and selecting text isn't a click.
              if ((event.target as Element).closest('a, button, [role="dialog"]')) return;
              if (window.getSelection()?.toString()) return;
              openThread(post);
            }
          : undefined
      }
    >
      <div className="mb-2 flex items-center gap-2">
        <ProfilePicture userId={post.author_id} className="size-6" />
        <Link to={profilePath(post.author_handle)} className="min-w-0 flex-1 truncate text-sm hover:underline">
          <span className="font-bold">{post.author_display_name}</span>{' '}
          <span className="text-muted-foreground">@{post.author_handle}</span>
        </Link>
        <PostTimestamp time={post.created_at} edited={!!post.edited_at} />
      </div>
      {/* The wrapper lets the last line of the post drop its bottom margin. */}
      <div>
        <PortableText value={post.content} components={quotedComponents} />
      </div>
      {post.quoted_post_id && <p className="mt-3 text-sm text-muted-foreground">Quotes another post.</p>}
      {openThread && (
        // With nothing more to see, the button only appears for keyboards and screen readers, which can't click the box.
        <button
          type="button"
          className={`cursor-pointer text-sm underline ${hasContext ? 'mt-2' : 'sr-only focus-visible:not-sr-only'}`}
          onClick={() => openThread(post)}
        >
          {hasContext ? 'View thread' : 'Open post'}
        </button>
      )}
    </section>
  );
}

/** A line of a quoted post. A word too wide for the screen is cut off with a fade. */
function FadingLine({ style, children }: { style?: React.CSSProperties; children: React.ReactNode }) {
  const line = useRef<HTMLParagraphElement>(null);
  const [cut, setCut] = useState(false);

  useLayoutEffect(() => {
    const element = line.current!;
    const measure = () => setCut(element.scrollWidth > element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [children]);

  const fade = 'linear-gradient(to right, black 75%, transparent)';
  return (
    <p ref={line} className="mb-3 overflow-hidden last:mb-0" style={cut ? { ...style, maskImage: fade } : style}>
      {children}
    </p>
  );
}

/** The level of the list around this one, or 0. */
const ListLevel = createContext(0);

function PostList({ name, level, children }: { name: string; level: number; children: React.ReactNode }) {
  const outer = useContext(ListLevel);
  return (
    <ListLevel.Provider value={level}>
      <ol
        // A list inside another list's item also needs a gap below that item's text.
        className={`mb-2 last:mb-0 ${outer > 0 ? 'mt-2' : ''}`}
        style={{ listStyleType: listStyleType(name), paddingLeft: `${(level - outer) * LIST_TAB}rem` }}
      >
        {children}
      </ol>
    </ListLevel.Provider>
  );
}

const components: PortableTextComponents = {
  list: Object.fromEntries(
    LIST_NAMES.map((name) => [
      name,
      ({ children, value }) => (
        <PostList name={name} level={value.level ?? 1}>
          {children}
        </PostList>
      ),
    ]),
  ),
  listItem: ({ children }) => <li className="mb-2 wrap-anywhere pl-3 last:mb-0">{children}</li>,
  marks: {
    [LINK_TYPE]: ({ children, value }) => {
      const href = parseLink(value?.href);
      if (!href) return <>{children}</>;
      return (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-primary underline">
          {children}
        </a>
      );
    },
  },
  types: {
    [QUOTE_TYPE]: TimelineQuote,
    [CUSTOM_QUOTE_TYPE]: ({ value }) => <CustomQuote value={value} />,
  },
  block: {
    normal: ({ children, value }) => (
      <p className="mb-3 last:mb-0" style={indentStyle(value)}>
        {children}
      </p>
    ),
    h2: ({ children, value }) => (
      <h2 className="mt-4 mb-2 text-2xl font-bold" style={indentStyle(value)}>
        {children}
      </h2>
    ),
  },
};

const quotedComponents: PortableTextComponents = {
  ...components,
  block: {
    ...(components.block as object),
    normal: ({ children, value }) => <FadingLine style={indentStyle(value)}>{children}</FadingLine>,
  },
};

export type PostData = {
  id: string;
  author_id: string;
  author_handle: string;
  author_display_name: string;
  created_at: Date;
  edited_at?: Date | null;
  content: PortableTextBlock[];
  parent_id?: string | null;
  reply_to_handle?: string | null;
  reposted_by?: { handle: string; name: string };
  quoted_post_id?: string | null;
  quoted?: PostData | null;
  /** Only known for quoted posts. */
  has_replies?: boolean;
  /** The viewer's own bookmark note. */
  note?: string;
};
