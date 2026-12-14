import React, { useEffect } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Newsreader_600SemiBold,
  Newsreader_400Regular,
  Newsreader_400Regular_Italic,
} from '@expo-google-fonts/newsreader';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';
import { useReaderStore } from '../store/useReaderStore';
import { AppThemeProvider, useAppTheme } from '../components/ThemeContext';

function AppContent() {
  const hydrate = useReaderStore((state) => state.hydrate);
  const { colors } = useAppTheme();

  const [fontsLoaded] = useFonts({
    Newsreader_600SemiBold,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });

  useEffect(() => {
    hydrate();
  }, []);

  useEffect(() => {
    if (colors?.background) {
      SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
    }
  }, [colors?.background]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background || colors.screenBg }}>
      <StatusBar style={colors.statusBar} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background || colors.screenBg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="book/[id]" options={{ headerShown: false, presentation: 'card' }} />
        <Stack.Screen
          name="reader/[id]"
          options={{ headerShown: false, presentation: 'fullScreenModal' }}
        />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AppContent />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
