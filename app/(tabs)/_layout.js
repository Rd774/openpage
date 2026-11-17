import React from 'react';
import { Tabs } from 'expo-router';
import { useAppTheme } from '../../components/ThemeContext';

export default function TabsLayout() {
  const { colors } = useAppTheme();

  return (
    <Tabs
      initialRouteName="library"
      // No custom tabBar — the floating bottom tab bar has been removed.
      // Navigation to Settings is handled via the gear icon in each screen's header.
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none' },
        sceneStyle: { backgroundColor: colors.screenBg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          href: null,
          title: 'Discover',
        }}
      />
      <Tabs.Screen name="library" options={{ title: 'My Library' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
