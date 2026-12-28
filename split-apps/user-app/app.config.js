// app.config.js — used by Expo CLI and EAS Build.
// Environment variables in .env are available locally via process.env.
// For EAS Cloud builds, we fall back to the hardcoded values below so the
// built APK always has the correct Supabase configuration.

const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  'https://otcfegjzfipuyripbpjk.supabase.co';

const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im90Y2ZlZ2p6ZmlwdXlyaXBicGprIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMDY4MzMsImV4cCI6MjExMTg4MjgzM30.eL-mz6P_QxABna9cr0fXNazocVBLcLe3w3Zr9nzjyCA';

/** @type {import('expo/config').ExpoConfig} */
module.exports = {
  expo: {
    name: 'Epix Visuals Studios.co',
    slug: 'epix-visuals-studios-co',
    owner: process.env.EAS_OWNER || undefined,
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/images/adaptive-icon.png',
    scheme: 'epix-visuals',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    splash: {
      image: './assets/images/adaptive-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#141313ff',
    },
    updates: {
      url: 'https://u.expo.dev/59117d8c-75a3-4ea8-bfd0-54e1ed691fe1',
      runtimeVersion: {
        policy: 'appVersion'
      }
    },
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'app.rork.epix-visuals-studios-co',
      associatedDomains: ['applinks:studio.epix.co', 'applinks:epix-visuals.vercel.app'],
      infoPlist: {
        NSBonjourServices: ['_http._tcp', '_https._tcp'],
        NSLocalNetworkUsageDescription:
          'Allow local network access for authentication',
        NSBonjourServiceTypes: ['_http._tcp', '_https._tcp'],
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      softwareKeyboardLayoutMode: 'pan',
      adaptiveIcon: {
        foregroundImage: './assets/images/adaptive-icon.png',
        backgroundColor: '#ffffff',
      },
      permissions: [
        'INTERNET',
        'ACCESS_NETWORK_STATE',
      ],
      package: 'app.rork.epix_visuals_studios_co',
      enableProguardInReleaseBuilds: true,
      enableShrinkResourcesInReleaseBuilds: true,
      // NOTE: use short names — Expo prepends 'android.intent.action.' /
      // 'android.intent.category.' itself. Full names get doubled and produce
      // invalid intent filters in the manifest.
      intentFilters: [
        {
          action: 'VIEW',
          data: [
            {
              scheme: 'epix-visuals',
              host: 'auth',
              pathPrefix: '/callback',
            },
          ],
          category: [
            'BROWSABLE',
            'DEFAULT',
          ],
        },
        // Password reset deep link: epix-visuals://reset-password?code=...
        {
          action: 'VIEW',
          data: [
            {
              scheme: 'epix-visuals',
              host: 'reset-password',
            },
          ],
          category: [
            'BROWSABLE',
            'DEFAULT',
          ],
        },
        // Universal Links — studio.epix.co
        {
          action: 'VIEW',
          data: [
            {
              scheme: 'https',
              host: 'studio.epix.co',
              pathPrefix: '/unlock',
            },
          ],
          category: [
            'BROWSABLE',
            'DEFAULT',
          ],
        },
        {
          action: 'VIEW',
          data: [
            {
              scheme: 'https',
              host: 'studio.epix.co',
              pathPrefix: '/share',
            },
          ],
          category: [
            'BROWSABLE',
            'DEFAULT',
          ],
        },
        // Universal Links — epix-visuals.vercel.app (fallback domain)
        {
          action: 'VIEW',
          data: [
            {
              scheme: 'https',
              host: 'epix-visuals.vercel.app',
              pathPrefix: '/unlock',
            },
          ],
          category: [
            'BROWSABLE',
            'DEFAULT',
          ],
        },
      ],
    },
    androidNavigationBar: {
      visible: "immersive",
      backgroundColor: "#00000000",
    },
    web: {
      favicon: './assets/images/adaptive-icon.png',
    },
    plugins: [
      'expo-router',
      'expo-font',
      'expo-web-browser',
      [
        'expo-build-properties',
        {
          android: {
            minSdkVersion: 24,
            targetSdkVersion: 34,
            compileSdkVersion: 36,
            buildToolsVersion: '34.0.0',
            kotlinVersion: '2.1.20',
            ndkVersion: '26.1.10909125',
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            useLegacyPackaging: false,
          },
          ios: {
            newArchEnabled: true,
          },
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    extra: {
      router: {},
      eas: {
        projectId: '59117d8c-75a3-4ea8-bfd0-54e1ed691fe1',
      },
      // These are EXPO_PUBLIC_ vars — accessible via process.env in the app bundle
      EXPO_PUBLIC_SUPABASE_URL: SUPABASE_URL,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,
    },
  },
};
