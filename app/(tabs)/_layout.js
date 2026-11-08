import React from 'react';
import { Tabs } from 'expo-router';
import FloatingTabBar from '../../components/FloatingTabBar';
import { useAppTheme } from '../../components/ThemeContext';

export default function TabsLayout() {
  const { colors } = useAppTheme();

  return (
    <Tabs
      initialRouteName="library"
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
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
