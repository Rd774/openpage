import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNavigation, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from './ThemeContext';
import { SHAPES, SHADOWS, FONTS } from '../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const TAB_CONFIG = {
  library:  { label: 'Library',  icon: 'book-outline', activeIcon: 'book-outline' },
  settings: { label: 'Settings', icon: 'options-outline', activeIcon: 'options-outline' },
};

/**
 * Quiet Paper Floating Bottom Tab Bar
 * 220dp wide, centered, 56dp height, surface color with hairline stroke and soft shadow.
 * Active Tab: Soft tinted pill (activeTint) with ink icon and text label.
 * Inactive Tab: Icon only in secondary color.
 */
export default function FloatingTabBar(props) {
  const hookNavigation = useNavigation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();

  const navigation = props?.navigation || hookNavigation;
  const state = props?.state || { routes: [], index: 0 };
  const descriptors = props?.descriptors || {};

  // Filter out hidden routes (e.g. href === null)
  const visibleRoutes = (state.routes || []).filter((route) => {
    const descriptor = descriptors[route.key];
    const options = descriptor?.options || {};
    return options.href !== null;
  });

  const activeRoute = state.routes ? state.routes[state.index] : null;

  const barWidth = Math.min(220, SCREEN_WIDTH - 40);
  const bottomOffset = Math.max(Platform.OS === 'ios' ? 24 : 16, insets.bottom + 10);

  const activeBg = isDark ? 'rgba(127, 181, 160, 0.18)' : 'rgba(47, 93, 80, 0.12)';
  const activeBorder = isDark ? 'rgba(127, 181, 160, 0.35)' : 'rgba(47, 93, 80, 0.25)';

  return (
    <View
      style={[styles.floatingWrapper, { bottom: bottomOffset }]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.container,
          {
            width: barWidth,
            backgroundColor: colors.surface,
            borderColor: colors.hairline,
            ...SHADOWS.tabBar,
          },
        ]}
      >
        {visibleRoutes.map((route) => {
          const isFocused = activeRoute?.key === route.key;
          const config = TAB_CONFIG[route.name] || {
            label: route.name === 'library' ? 'Library' : 'Settings',
            icon: 'ellipse-outline',
            activeIcon: 'ellipse',
          };

          const onPress = () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

            let event = null;
            try {
              if (navigation?.emit) {
                event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
              }
            } catch (emitErr) {
              console.warn('[FloatingTabBar] emit tabPress ignored:', emitErr.message);
            }

            if (!isFocused && (!event || !event.defaultPrevented)) {
              try {
                if (route.name === 'settings') {
                  router.push('/(tabs)/settings');
                } else if (route.name === 'index' || route.name === 'library') {
                  router.push('/(tabs)/library');
                } else {
                  router.push(`/(tabs)/${route.name}`);
                }
              } catch {
                try {
                  router.push(`/${route.name}`);
                } catch (navErr) {
                  console.warn('[FloatingTabBar] Navigation error:', navErr.message);
                }
              }
            }
          };

          return (
            <TouchableOpacity
              key={route.key}
              activeOpacity={0.75}
              onPress={onPress}
              style={[
                styles.tabItem,
                isFocused && [
                  styles.activeTabItem,
                  {
                    backgroundColor: activeBg,
                    borderColor: activeBorder,
                  },
                ],
              ]}
            >
              <Ionicons
                name={isFocused ? config.activeIcon : config.icon}
                size={isFocused ? 18 : 20}
                color={isFocused ? colors.accent : colors.secondary}
              />
              {isFocused && (
                <Text style={[styles.activeTabLabel, { color: colors.accent }]}>
                  {config.label}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 99,
  },
  container: {
    height: 56,
    borderRadius: SHAPES.tabBarRadius, // 28dp fully rounded
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderWidth: 1,
  },
  tabItem: {
    height: 40,
    minWidth: 44,
    paddingHorizontal: 12,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeTabItem: {
    paddingHorizontal: 16,
    borderWidth: 1,
  },
  activeTabLabel: {
    fontSize: 13,
    fontFamily: FONTS.sansMedium,
    fontWeight: '600',
    marginLeft: 7,
    letterSpacing: -0.1,
  },
});
