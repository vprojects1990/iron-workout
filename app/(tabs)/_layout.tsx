import { Platform } from 'react-native';
import { NativeTabs, Icon, Label } from 'expo-router/unstable-native-tabs';
import React from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { TextStyles } from '@/constants/Typography';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { ErrorBoundary } from '@/components/ErrorBoundary';

// Same icon family as the rest of the app (Ionicons); outline when unselected, filled when selected
function TabBarIcon(props: { name: React.ComponentProps<typeof Ionicons>['name']; color: string }) {
  return <Ionicons size={24} {...props} />;
}

export default function TabLayout() {
  const colorScheme = useColorScheme();

  if (Platform.OS === 'ios' && parseInt(Platform.Version, 10) >= 26) {
    return (
      <ErrorBoundary>
        <NativeTabs tintColor={Colors[colorScheme ?? 'light'].tint}>
          <NativeTabs.Trigger name="workout">
            <Icon sf="dumbbell.fill" />
            <Label>Workout</Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="history">
            <Icon sf="calendar" />
            <Label>History</Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="nutrition">
            <Icon sf="fork.knife" />
            <Label>Nutrition</Label>
          </NativeTabs.Trigger>
          <NativeTabs.Trigger name="insights">
            <Icon sf="chart.bar.fill" />
            <Label>Insights</Label>
          </NativeTabs.Trigger>
        </NativeTabs>
      </ErrorBoundary>
    );
  }
  return (
    <ErrorBoundary>
      <Tabs
        screenOptions={{
          tabBarLabelStyle: TextStyles.tabLabel,
          tabBarInactiveTintColor: Colors[colorScheme ?? 'light'].textTertiary,
          tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
          headerShown: false,
        }}
        initialRouteName="workout"
      >
        <Tabs.Screen
          name="workout"
          options={{
            title: 'Workout',
            tabBarIcon: ({ color, focused }) => (
              <TabBarIcon name={focused ? 'barbell' : 'barbell-outline'} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'History',
            tabBarIcon: ({ color, focused }) => (
              <TabBarIcon name={focused ? 'calendar' : 'calendar-outline'} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="nutrition"
          options={{
            title: 'Nutrition',
            tabBarIcon: ({ color, focused }) => (
              <TabBarIcon name={focused ? 'restaurant' : 'restaurant-outline'} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="insights"
          options={{
            title: 'Insights',
            tabBarIcon: ({ color, focused }) => (
              <TabBarIcon name={focused ? 'stats-chart' : 'stats-chart-outline'} color={color} />
            ),
          }}
        />
      </Tabs>
    </ErrorBoundary>
  );
}
