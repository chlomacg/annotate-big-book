import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { authClient } from '@/lib/backend';
import { describeSignInError } from '@/lib/errors';
import { toast } from './ui/toast';

/** Reports failures that don't belong to any one button: a sign-in that bounced back, or a session check. */
export function SessionErrors() {
  const [params, setParams] = useSearchParams();
  const code = params.get('error');
  const { error } = authClient.useSession();

  useEffect(() => {
    if (!code) return;
    toast.error(describeSignInError(code));
    setParams(
      (current) => {
        current.delete('error');
        current.delete('error_description');
        return current;
      },
      { replace: true },
    );
  }, [code, setParams]);

  useEffect(() => {
    if (error)
      toast.error('Couldn’t check whether you’re signed in: the server can’t be reached or returned an error.');
  }, [error]);

  return null;
}
