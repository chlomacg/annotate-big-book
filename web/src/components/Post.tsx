import type { PortableTextBlock } from '@portabletext/editor';
import { PortableText, type PortableTextComponents } from '@portabletext/react';
import { PostTimestamp } from './PostTimestamp';
import ProfilePicture from './ProfilePicture';
import { TimelineQuote } from './timeline/TimelineQuote';
import { QUOTE_TYPE } from '@/lib/post-editor/post';
import { indentStyle } from '@/lib/post-editor/indent';

export function Post({ postData }: { postData: PostData }) {
  return (
    <div className="grid grid-cols-[max-content_auto] gap-x-4 gap-y-2">
      <a href="TODOO">
        <ProfilePicture userId={postData.author_id} />
      </a>
      <div className="flex flex-row justify-between">
        <div className="flex flex-col justify-center gap-1">
          <span className="text-sm font-bold">{postData.author_display_name}</span>
          <span className="text-xs text-muted-foreground">@{postData.author_handle}</span>
        </div>
        <PostTimestamp time={postData.created_at} />
      </div>
      <div></div>
      <div>
        <PortableText value={postData.content} components={components} />
      </div>
    </div>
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
};
