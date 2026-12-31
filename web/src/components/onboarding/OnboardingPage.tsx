import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { authClient, trpc } from '@/lib/backend';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import ProfilePicture from '../ProfilePicture';
import {
  DISPLAY_NAME_MAX,
  HANDLE_MAX,
  HANDLE_MIN,
  parseDisplayName,
  parseHandle,
} from '../../../../api/src/shared/profile';
import { FEED_PATH } from '../../../../api/src/shared/routing';

// A full page load, so the session and every cached query start fresh.
const goToFeed = () => window.location.replace(FEED_PATH);

export function OnboardingPage() {
  const userId = authClient.useSession().data?.user.id;

  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<{ handle?: string; displayName?: string; form?: string }>({});

  const parsedHandle = parseHandle(handle);

  // Wait for a pause in typing before asking whether the handle is free.
  const [settledHandle, setSettledHandle] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettledHandle(handle), 400);
    return () => clearTimeout(timer);
  }, [handle]);
  const availability = useQuery(
    trpc.onboarding.checkHandle.queryOptions(settledHandle, {
      enabled: settledHandle === handle && parseHandle(settledHandle).ok,
    }),
  );
  const availabilityIsCurrent = settledHandle === handle && parsedHandle.ok;

  const complete = useMutation({
    ...trpc.onboarding.complete.mutationOptions(),
    onSuccess: (result) => {
      if (result.ok) goToFeed();
      else setErrors(result.errors);
    },
    onError: (error) => {
      // Finished in another tab.
      if (error.message === 'ALREADY_ONBOARDED') goToFeed();
      else setErrors({ form: 'Something went wrong. Please try again.' });
    },
  });
  // Stays true after success so the form can't be sent twice while the feed loads.
  const submitting = complete.isPending || (complete.isSuccess && complete.data.ok);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const name = parseDisplayName(displayName);
    if (!parsedHandle.ok || !name.ok) {
      setErrors({
        handle: parsedHandle.ok ? undefined : parsedHandle.error,
        displayName: name.ok ? undefined : name.error,
      });
      return;
    }
    setErrors({});
    complete.mutate({ handle, displayName });
  };

  const handleError =
    errors.handle ?? (availabilityIsCurrent && availability.data?.error ? availability.data.error : undefined);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-4 py-10 font-sans antialiased">
      <header className="flex flex-col gap-2">
        {userId && <ProfilePicture userId={userId} />}
        <h1 className="text-2xl font-bold">Choose how you’ll appear</h1>
        <p className="text-sm text-muted-foreground">
          Finish this step to use the site. You don’t need to use your real name, and you can’t change these later.
        </p>
      </header>

      <form onSubmit={submit} noValidate>
        <FieldGroup>
          <Field data-invalid={!!handleError}>
            <FieldLabel htmlFor="handle">Handle</FieldLabel>
            <Input
              id="handle"
              value={handle}
              onChange={(e) => {
                setHandle(e.target.value);
                setErrors((current) => ({ ...current, handle: undefined }));
              }}
              maxLength={HANDLE_MAX}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={!!handleError}
              aria-describedby="handle-help"
            />
            <FieldDescription id="handle-help">
              Your public, unique identifier. {HANDLE_MIN}–{HANDLE_MAX} letters, numbers or underscores.
            </FieldDescription>
            {handleError ? (
              <FieldError>{handleError}</FieldError>
            ) : (
              parsedHandle.ok && (
                <p className="text-sm" aria-live="polite">
                  You’ll be <strong>@{parsedHandle.value}</strong>
                  {availabilityIsCurrent && availability.data?.available && ' · available'}
                </p>
              )
            )}
          </Field>

          <Field data-invalid={!!errors.displayName}>
            <FieldLabel htmlFor="display-name">Display name</FieldLabel>
            <Input
              id="display-name"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                setErrors((current) => ({ ...current, displayName: undefined }));
              }}
              autoComplete="off"
              aria-invalid={!!errors.displayName}
              aria-describedby="display-name-help"
            />
            <FieldDescription id="display-name-help">
              Shown to other people. A pseudonym is encouraged. Up to {DISPLAY_NAME_MAX} characters.
            </FieldDescription>
            {errors.displayName && <FieldError>{errors.displayName}</FieldError>}
          </Field>

          {errors.form && <FieldError>{errors.form}</FieldError>}

          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Continue'}
          </Button>
        </FieldGroup>
      </form>

      <button
        type="button"
        className="cursor-pointer self-center text-sm text-muted-foreground underline"
        onClick={() => authClient.signOut()}
      >
        Sign out
      </button>
    </main>
  );
}
