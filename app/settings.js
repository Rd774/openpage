import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Root Settings Route Fallback
 * Redirects to the main tab settings screen to ensure both
 * router.push('/settings') and router.push('/(tabs)/settings')
 * resolve cleanly without navigator mismatch errors.
 */
export default function SettingsRedirect() {
  return <Redirect href="/(tabs)/settings" />;
}
