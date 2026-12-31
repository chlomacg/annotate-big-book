import './env';
import * as trpcExpress from '@trpc/server/adapters/express';
import express from 'express';
import cors from 'cors';
import { toNodeHandler } from 'better-auth/node';
import { appRouter, createContext } from './appRouter';
import { auth } from './auth';

const port = 4000;

const app = express();

const whitelist = [
  `http://localhost:5173`,
  `http://localhost:5174`,
  'https://annotationsanonymous.com',
  'https://www.annotationsanonymous.com',
];
const authCorsOptions: cors.CorsOptions = {
  credentials: true, // This is important.
  origin: whitelist,
  allowedHeaders: ['Access-Control-Allow-Origin', 'Content-Type'],
};

app.use(
  '/trpc',
  cors(authCorsOptions),
  trpcExpress.createExpressMiddleware({
    router: appRouter,
    createContext,
    onError({ error, path }) {
      // The full cause goes to the log; the browser gets a readable summary.
      if (error.code === 'INTERNAL_SERVER_ERROR')
        console.error(`tRPC ${path ?? '(unknown)'} failed:`, error.cause ?? error);
    },
  }),
);

app.all('/auth/{*any}', cors(authCorsOptions), toNodeHandler(auth));

// Anything Express itself catches, such as a failure inside sign-in.
app.use((error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error(`${req.method} ${req.path} failed:`, error);
  if (res.headersSent) return next(error);
  res.status(500).json({ message: 'The server hit an unexpected problem (500). Try again in a moment.' });
});

app.listen(port, (error?: Error) => {
  if (error) {
    console.error(`The API could not listen on port ${port}: ${error.message}. Is it already running?`);
    process.exit(1);
  }
  console.log(`TRPC and better auth listening on port ${port}`);
});
