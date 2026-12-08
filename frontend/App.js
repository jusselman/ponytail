import { useState } from 'react';
import AuthScreen from './src/screens/LoginScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import MusicianOnboardingScreen from './src/screens/MusicianOnboardingScreen';
import HomeScreen from './src/screens/HomeScreen';
import SearchScreen from './src/screens/SearchScreen';
import { PlayerProvider } from './src/context/PlayerContext';
import MyMusicScreen from './src/screens/MyMusicScreen';
import RadioScreen from './src/screens/RadioScreen';
import BulletinScreen from './src/screens/BulletinScreen';
import { UIProvider } from './src/context/UIContext';
import { A11yGlobalStyles, SkipLink } from './src/components/A11yGlobal';

// Screens with a header worth skipping past (see components/A11yGlobal.jsx)
const SKIPPABLE = ['home', 'search', 'mymusic', 'radio', 'bulletin'];

export default function App() {
  const [screen, setScreen] = useState("login");

return (
  <PlayerProvider>
    <UIProvider setScreen={setScreen} screen={screen}>
      <A11yGlobalStyles />
      {SKIPPABLE.includes(screen) && <SkipLink />}
      {screen === "login" && <AuthScreen setScreen={setScreen} />}
      {screen === "onboarding" && <OnboardingScreen setScreen={setScreen} />}
      {screen === "musician-onboarding" && <MusicianOnboardingScreen setScreen={setScreen} />}
      {screen === "search" && <SearchScreen setScreen={setScreen} />}
      {screen === "home" && <HomeScreen setScreen={setScreen} />}
      {screen === "mymusic" && <MyMusicScreen setScreen={setScreen} />}
      {screen === "radio" && <RadioScreen setScreen={setScreen} />}
      {screen === "bulletin" && <BulletinScreen setScreen={setScreen} />}
    </UIProvider>
  </PlayerProvider>
);
}