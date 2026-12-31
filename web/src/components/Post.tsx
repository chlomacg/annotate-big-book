import type { PortableTextBlock } from '@portabletext/editor';
import { Link } from 'react-router-dom';
import { profilePath } from '@/lib/paths';
import { PortableText, type PortableTextComponents } from '@portabletext/react';
import { PostTimestamp } from './PostTimestamp';
import ProfilePicture from './ProfilePicture';
import { TimelineQuote } from './timeline/TimelineQuote';
import { QUOTE_TYPE } from '@/lib/post-editor/post';
import { indentStyle } from '@/lib/post-editor/indent';
import { useContext } from 'react';
import { Collapsible } from './Collapsible';
import { OpenThread } from '@/lib/hooks/useOpenThread';

export function Post({ postData }: { postData: PostData }) {
  return (
    <div className="grid grid-cols-[max-content_auto] gap-x-4 gap-y-2">
      {/* The name beside it is the link keyboards and screen readers use. */}
      <Link to={profilePath(postData.author_handle)} aria-hidden tabIndex={-1}>
        <ProfilePicture userId={postData.author_id} />
      </Link>
      <div className="flex flex-row justify-between">
        <Link to={profilePath(postData.author_handle)} className="flex flex-col justify-center gap-1 hover:underline">
          <span className="text-sm font-bold">{postData.author_display_name}</span>
          <span className="text-xs text-muted-foreground">@{postData.author_handle}</span>
        </Link>
        <PostTimestamp time={postData.created_at} />
      </div>
      <div></div>
      <div>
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
          {postData.quoted_post_id && <QuotedPost post={postData.quoted} />}
        </Collapsible>
      </div>
    </div>
  );
}

/** The post inside a quote post. Null means it can't be shown to this viewer. */
export function QuotedPost({ post }: { post: PostData | null | undefined }) {
  const openThread = useContext(OpenThread);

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
      className="my-2 rounded-lg border border-input p-3"
    >
      <div className="mb-2 flex items-center gap-2">
        <ProfilePicture userId={post.author_id} className="size-6" />
        <Link to={profilePath(post.author_handle)} className="min-w-0 flex-1 truncate text-sm hover:underline">
          <span className="font-bold">{post.author_display_name}</span>{' '}
          <span className="text-muted-foreground">@{post.author_handle}</span>
        </Link>
        <PostTimestamp time={post.created_at} />
      </div>
      <PortableText value={post.content} components={components} />
      {post.quoted_post_id && <p className="text-sm text-muted-foreground">Quotes another post.</p>}
      {openThread && (
        <button type="button" className="mt-2 cursor-pointer text-sm underline" onClick={() => openThread(post)}>
          View thread
        </button>
      )}
    </section>
  );
}

const components: PortableTextComponents = {
  marks: {},
  types: {
    [QUOTE_TYPE]: TimelineQuote,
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
  /** The viewer's own bookmark note. */
  note?: string;
};
