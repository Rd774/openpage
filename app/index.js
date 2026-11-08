import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Root Entry Route
 * Immediately redirects to the main library tab.
 */
export default function Index() {
  return <Redirect href="/(tabs)/library" />;
}
