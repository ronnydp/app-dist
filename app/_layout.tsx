import {
    DarkTheme,
    DefaultTheme,
    ThemeProvider,
} from "@react-navigation/native";
import { Stack, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";

import SessionActionsMenu from "@/components/session-actions-menu";
import UpdateNotice from "@/components/UpdateNotice";
import { BrandColors } from "@/constants/theme";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { supabase } from "@/lib/supabase";
import { useEffect } from "react";
import { ActivityIndicator, AppState, StyleSheet, Text, View } from "react-native";

import Toast from "@/components/Toast";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ProductProvider } from "@/contexts/ProductContext";
import { ToastProvider } from "../contexts/ToastsContext";

export default function RootLayout() {


  useEffect(() => {
    const subcription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        supabase.auth.startAutoRefresh();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });
    return () => {
      subcription.remove();
    };
  }, []);

  return (
    <ToastProvider>
      <AuthProvider>
        <ProductProvider>
          <RootNavigator />
        </ProductProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

function RootNavigator() {
  const pathname = usePathname();
  const hiddenSessionMenuRoutes = new Set([
    "/login",
    "/",
    "/profile",
    "/about",
    "/newProduct",
    "/newCustomer",
    "/newOrder",
    "/detailOrder",
    "/attendanceAdmin",
    "/detailAttendance",
    "/editProfile",
    "/detailUser",
    "/newUser",
    "/forgot-password",
    "/reset-password",
    "/changePassword",
    "/disabled-account",
  ]);
  const colorScheme = useColorScheme();
  const showSessionMenu = !hiddenSessionMenuRoutes.has(pathname);
  const { session, role, isLoading, isUserDisabled } = useAuth()
  
  if (isLoading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
          <Text style={styles.loadingText}>Cargando sesión...</Text>
        </View>
      );
    }

  return (
    <ThemeProvider
      value={colorScheme === "dark" ? DarkTheme : DefaultTheme}
    >
      <Stack>
        <Stack.Screen name="index" options={{headerShown: false}} />
        <Stack.Screen name="reset-password" options={{ headerShown: false }} />
        <Stack.Protected guard={!session}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="forgot-password" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !isUserDisabled}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="newCustomer"
            options={{
              presentation: "modal",
              title: "Nuevo Cliente",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="detailCustomer"
            options={{
              presentation: "modal",
              title: "Detalle de cliente",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="menuOptions"
            options={{
              presentation: "modal",
              title: "Opciones",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="users"
            options={{
              presentation: "modal",
              title: "Usuarios",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="newProduct"
            options={{
              presentation: "modal",
              title: "Nuevo Producto",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="newOrder"
            options={{
              presentation: "modal",
              title: "Nuevo Pedido",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="detailOrder"
            options={{
              presentation: "modal",
              title: "Detalle de pedido",
              headerStyle: { backgroundColor: BrandColors.primary },
              // headerTintColor: "#fff",
              headerTintColor: "#fff",
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 }
            }}
          />
          <Stack.Screen
            name="detailProduct"
            options={{
              presentation: "modal",
              title: "Detalle de Producto",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="detailAttendance"
            options={{
              presentation: "modal",
              title: "Detalle de Asistencia",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="asistencia"
            options={{
              title: "Asistencia",
              headerStyle: { backgroundColor: BrandColors.primary},
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="editProfile"
            options={{
              presentation: "modal",
              title: "Editar Perfil",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              // headerTitleAlign: "center",
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="detailUser"
            options={{
              presentation: "modal",
              title: "Detalle de usuario",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="newUser"
            options={{
              presentation: "modal",
              title: "Nuevo usuario",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="changePassword"
            options={{
              presentation: "modal",
              title: "Cambiar contraseña",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              headerTintColor: "#fff",
            }}
          />
          <Stack.Screen
            name="about"
            options={{
              presentation: "modal",
              title: "Acerca de MIKARI",
              headerStyle: { backgroundColor: BrandColors.primary },
              headerTitleStyle: { fontWeight: "bold", fontSize: 18 },
              headerTintColor: "#fff",
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!!session && isUserDisabled}>
          <Stack.Screen name="disabled-account" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
      <Toast />
      {showSessionMenu && <SessionActionsMenu />}
      {!!session && pathname !== "/" && pathname !== "/login" && pathname !== "/disabled-account" &&
        pathname !== "/forgot-password" && pathname !== "/reset-password" &&
        <UpdateNotice key={session.user.id} />}
      <StatusBar style="light" />
    </ThemeProvider>
  )
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#f3f4f6',
  },
  loadingText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
});