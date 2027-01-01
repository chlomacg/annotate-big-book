import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { authClient, queryClient, trpc } from '@/lib/backend';
import { describeError } from '@/lib/errors';
import { usePromptLogin } from '@/lib/hooks/usePromptLogin';
import { profilePath } from '@/lib/paths';
import { DISPLAY_NAME_MAX, HANDLE_MAX, HANDLE_MIN } from '../../../api/src/shared/profile';
import { LoadError } from './LoadError';
import { PostSkeletons } from './PostSkeleton';
import { Description, Field as SwitchField, Label } from '@headlessui/react';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Input } from './ui/Input';
import { Toggle } from './ui/Toggle';
import { toast } from './ui/toast';

export function SettingsPage() {
  const { data: session, isPending } = authClient.useSession();
  const promptLogin = usePromptLogin();
  useEffect(() => {
    window.scrollTo(0, 0); // braces: newer browsers return a promise here
  }, []);
  const account = useQuery(trpc.account.get.queryOptions(undefined, { enabled: !!session, meta: { inline: true } }));

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Account settings</h1>
      {!isPending && !session ? (
        <div className="flex flex-col items-start gap-3">
          <p>Sign in to change your settings.</p>
          <Button
            onClick={promptLogin({ message: 'Please sign in', description: 'Then you can change your settings' })}
          >
            Log in
          </Button>
        </div>
      ) : account.data ? (
        <SettingsForm saved={account.data} />
      ) : (
        <>
          {account.error && (
            <LoadError
              what="Your settings couldn’t be loaded"
              error={account.error}
              retry={account.refetch}
              retrying={account.isFetching}
            />
          )}
          <PostSkeletons count={1} />
        </>
      )}
    </>
  );
}

type Saved = { handle: string; displayName: string; private: boolean };

function SettingsForm({ saved }: { saved: Saved }) {
  const session = authClient.useSession();
  const [handle, setHandle] = useState(saved.handle);
  const [displayName, setDisplayName] = useState(saved.displayName);
  const [isPrivate, setPrivate] = useState(saved.private);
  const [errors, setErrors] = useState<{ handle?: string; displayName?: string; form?: string }>({});

  const update = useMutation({
    ...trpc.account.update.mutationOptions(),
    meta: { inline: true },
    onSuccess: async (result) => {
      if (!result.ok) return setErrors(result.errors);
      setErrors({});
      setHandle(result.handle);
      // Names and visibility show up all over the site.
      await Promise.all([queryClient.invalidateQueries(), session.refetch()]);
      toast('Settings saved');
    },
    onError: (error) => setErrors({ form: `Your settings weren’t saved. ${describeError(error)}` }),
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-7"
      onSubmit={(e) => {
        e.preventDefault();
        update.mutate({ handle, displayName, private: isPrivate });
      }}
    >
      <Field
        id="handle"
        label="Handle"
        error={errors.handle}
        help={`${HANDLE_MIN}–${HANDLE_MAX} letters, numbers or underscores. Changing it changes your profile’s address, and the old one becomes free for anyone to take.`}
      >
        <Input
          id="handle"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          maxLength={HANDLE_MAX}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={!!errors.handle}
          aria-describedby="handle-help"
        />
      </Field>
      <Field
        id="display-name"
        label="Display name"
        error={errors.displayName}
        help={`Shown to other people. Up to ${DISPLAY_NAME_MAX} characters.`}
      >
        <Input
          id="display-name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          autoComplete="off"
          aria-invalid={!!errors.displayName}
          aria-describedby="display-name-help"
        />
      </Field>
      <SwitchField className="flex items-start justify-between gap-4">
        <div>
          <Label className="text-sm font-medium">Private account</Label>
          <Description className="text-sm text-muted-foreground">
            Only you and followers you approve can see your posts, replies, likes and reposts. People who already follow
            you keep access until you remove them. Your name, handle and follower lists stay visible. Switching back to
            public approves everyone waiting.
          </Description>
        </div>
        <Toggle state={isPrivate} onToggle={() => setPrivate((value) => !value)} />
      </SwitchField>

      {errors.form && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      <div className="flex items-center justify-between">
        <Link to={profilePath(saved.handle)} className="flex items-center gap-2 text-sm underline">
          <ArrowLeft className="size-4" /> Your profile
        </Link>
        <Button type="submit" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
