import bigBook from '@/bigBook.json';
import { buildBook, type Book, type BookSource } from './bookModel';
import type { BookJson } from '../../../books/scripts/lib/parsedText';

/**
 * To add a book: drop its BookJson file in this folder and add an entry here.
 * `id` is saved inside posts, so don't change it afterwards.
 */
const sources: BookSource[] = [{ id: 'big-book', title: 'Alcoholics Anonymous', data: bigBook as unknown as BookJson }];

export const books: Book[] = sources.map(buildBook);
