import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import FloatingTabBar from '../../components/FloatingTabBar';
import { useAppTheme } from '../../components/ThemeContext';

export default function TabsLayout() {
  const { colors } = useAppTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        initialRouteName="library"
        detachInactiveScreens={false}
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          lazy: false,
          animation: 'shift',
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            href: null,
            title: 'Discover',
          }}
        />
        <Tabs.Screen name="library" options={{ title: 'Library' }} />
        <Tabs.Screen name="highlights" options={{ title: 'Highlights' }} />
        <Tabs.Screen name="metrics" options={{ title: 'Metrics' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </View>
  );
}
