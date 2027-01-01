import type { PortableTextBlock } from '@portabletext/editor';
import { Link } from 'react-router-dom';
import { profilePath } from '@/lib/paths';
import { PortableText, type PortableTextComponents } from '@portabletext/react';
import { PostTimestamp } from './PostTimestamp';
import ProfilePicture from './ProfilePicture';
import { TimelineQuote } from './timeline/TimelineQuote';
import { CUSTOM_QUOTE_TYPE, LINK_TYPE, QUOTE_TYPE } from '@/lib/post-editor/post';
import { parseLink } from '@/lib/post-editor/link';
import { CustomQuote } from './post-editor/CustomQuote';
import { indentStyle } from '@/lib/post-editor/indent';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { Collapsible } from './Collapsible';
import { OpenThread } from '@/lib/hooks/useOpenThread';

export function Post({ postData }: { postData: PostData }) {
  return (
    <div className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
      {/* The name beside it is the link keyboards and screen readers use. */}
      <Link to={profilePath(postData.author_handle)} aria-hidden tabIndex={-1}>
        <ProfilePicture userId={postData.author_id} />
      </Link>
      <div className="flex flex-row justify-between gap-2">
        <Link to={profilePath(postData.author_handle)} className="flex min-w-0 flex-col justify-center gap-1 wrap-anywhere hover:underline">
          <span className="text-sm font-bold">{postData.author_display_name}</span>
          <span className="text-xs text-muted-foreground">@{postData.author_handle}</span>
        </Link>
        <PostTimestamp time={postData.created_at} />
      </div>
      <div></div>
      <div className="wrap-anywhere">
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
        // Phones have no width to spare for the indent beside the profile picture.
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
              if ((event.target as Element).closest('a, button, dialog, [role="dialog"]')) return;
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
        <PostTimestamp time={post.created_at} />
      </div>
      <PortableText value={post.content} components={quotedComponents} />
      {post.quoted_post_id && <p className="text-sm text-muted-foreground">Quotes another post.</p>}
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
    <p ref={line} className="overflow-hidden" style={cut ? { ...style, maskImage: fade } : style}>
      {children}
    </p>
  );
}

const components: PortableTextComponents = {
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
    normal: ({ children, value }) => <p style={indentStyle(value)}>{children}</p>,
    h2: ({ children, value }) => (
      <h2 className="mt-4 mb-2 text-2xl font-bold" style={indentStyle(value)}>
        {children}
      </h2>
    ),
    blockquote: ({ children }) => {
      return <blockquote className="border-l-3 border-l-input p-2 my-2">{children}</blockquote>;
    },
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
  content: PortableTextBlock[];
  reply_to_handle?: string | null;
  reposted_by?: { handle: string; name: string };
  quoted_post_id?: string | null;
  quoted?: PostData | null;
  /** Only known for quoted posts. */
  has_replies?: boolean;
  /** The viewer's own bookmark note. */
  note?: string;
};
