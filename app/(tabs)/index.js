import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Discover Screen (Deprecated)
 * OpenPage operates as a 100% offline local document reader.
 * The primary entry point is the Library screen.
 */
export default function DiscoverScreen() {
  return <Redirect href="/(tabs)/library" />;
}
