import { buildBook, type BookSource } from '../../web/src/lib/post-editor/bookModel';
import bigBook from '../../web/src/bigBook.json';

// The server's copy of the books, built once at startup. Ids must match web/src/lib/post-editor/books.ts.
export const books = [{ id: 'big-book', title: 'Alcoholics Anonymous', data: bigBook as unknown }].map((source) =>
  buildBook(source as BookSource),
);
