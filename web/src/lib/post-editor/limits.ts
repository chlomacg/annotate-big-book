/** Shared by the picker and the server, so the UI never builds a post the server rejects. */
export const LIMITS = {
  titleLength: 200,
  blocks: 500,
  spansPerBlock: 500,
  textLength: 50_000, // all typed text in a post
  quotes: 50,
  passagesPerQuote: 10,
  wordsPerQuote: 600,
  customQuoteLength: 5_000, // a quote someone typed in; also counts towards textLength
  sourceLength: 200,
  linkLength: 2_000,
  indent: 5, // deepest indent level of a text block
  listLevel: 10, // deepest list inside a list; the editor's own maximum
};
