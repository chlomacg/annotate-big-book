import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { BigBookReader } from './components/BigBookReader';
import { FeedPage } from './components/FeedPage';
import { ProfileRoute } from './components/ProfilePage';
import { PostRoute } from './components/PostPage';
import { FollowsPage } from './components/FollowsPage';
import { SettingsPage } from './components/SettingsPage';
import { SocialLayout } from './components/SocialLayout';
import { SessionErrors } from './components/SessionErrors';
import { OnboardingGate } from './components/onboarding/OnboardingGate';
import { OnboardingPage } from './components/onboarding/OnboardingPage';
import { FEED_PATH, ONBOARDING_PATH } from '../../api/src/shared/routing';

function App() {
  return (
    <BrowserRouter>
      <SessionErrors />
      <OnboardingGate>
        <Routes>
          <Route path={ONBOARDING_PATH} element={<OnboardingPage />} />
          <Route path="/" element={<BigBookReader />}></Route>
          <Route element={<SocialLayout />}>
            <Route path={FEED_PATH} element={<FeedPage />} />
            <Route path="/u/:handle" element={<ProfileRoute />} />
            <Route path="/u/:handle/follows" element={<FollowsPage />} />
            <Route path="/post/:id" element={<PostRoute />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route
            path="*"
            element={
              <main className="mx-auto flex max-w-md flex-col gap-3 px-4 py-16 font-sans">
                <h1 className="text-xl font-bold">Page not found</h1>
                <p>There’s no page at this address.</p>
                <a href="/" className="underline">
                  Go to the reader
                </a>
              </main>
            }
          />
        </Routes>
      </OnboardingGate>
    </BrowserRouter>
  );
}

export default App;
