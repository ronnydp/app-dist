import { BrandColors } from "@/constants/theme";
import { useToast } from "@/contexts/ToastsContext";
import { authService } from "@/services/auth-service";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function DisabledAccountScreen() {
    const [isLoading, setIsLoading] = useState(false);
    const { showToast } = useToast();
    const current_year = new Date().getFullYear();

    const handleLogout = async () => {
        try {
            setIsLoading(true);
            const result = await authService.logout();
            if (result.ok) {
                router.replace("/login");
            } else {
                showToast("Error al cerrar sesión", "error");
            }
        } catch {
            showToast("Error al cerrar sesión", "error");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <LinearGradient
            colors={[BrandColors.primary, BrandColors.light, BrandColors.dark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.container}
        >
            <SafeAreaView style={styles.container}>
                <View
                    style={{
                        position: "absolute",
                        width: 350,
                        height: 350,
                        borderRadius: 175,
                        backgroundColor: "rgba(255,255,255,0.08)",
                        top: -100,
                        right: -120,
                    }}
                />

                <View
                    style={{
                        position: "absolute",
                        width: 250,
                        height: 250,
                        borderRadius: 125,
                        backgroundColor: "rgba(255,255,255,0.05)",
                        bottom: -80,
                        left: -80,
                    }}
                />

                <KeyboardAvoidingView style={styles.content} behavior="padding">
                    <View style={styles.header}>
                        <Image
                            source={require("../assets/images/icon-mikari.png")}
                            style={styles.image}
                        />
                        <Text style={styles.title}>Cuenta Deshabilitada</Text>
                        <Text style={styles.subtitle}>
                            Tu acceso ha sido restringido
                        </Text>
                    </View>

                    <View style={styles.messageContainer}>
                        <View style={styles.iconContainer}>
                            <Ionicons
                                name="lock-closed"
                                size={48}
                                color={BrandColors.primary}
                            />
                        </View>

                        <Text style={styles.messageTitle}>
                            Tu cuenta está deshabilitada
                        </Text>

                        <Text style={styles.messageText}>
                            Tu cuenta ha sido deshabilitada por el administrador. Si crees que esto es un error, ponte en contacto con el equipo de administración.
                        </Text>

                        <View style={styles.infoBox}>
                            <Ionicons
                                name="information-circle-outline"
                                size={20}
                                color={BrandColors.primary}
                                style={styles.infoIcon}
                            />
                            <Text style={styles.infoText}>
                                No podrás acceder a la aplicación hasta que tu cuenta sea reactivada.
                            </Text>
                        </View>
                    </View>

                    <Pressable
                        style={[
                            styles.logoutButton,
                            isLoading && styles.logoutButtonDisabled,
                        ]}
                        onPress={handleLogout}
                        disabled={isLoading}
                    >
                        <Text style={styles.logoutButtonText}>
                            {isLoading ? (
                                <ActivityIndicator color="#fff" size="small" />
                            ) : (
                                "CERRAR SESIÓN"
                            )}
                        </Text>
                    </Pressable>

                    <View style={styles.footer}>
                        <Text style={styles.copyright}>
                            © {current_year} Distribuidora Santa Irene - Mikari
                        </Text>
                        <Text style={styles.rights}>Todos los derechos reservados.</Text>
                    </View>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    content: {
        flex: 1,
        marginTop: 40,
        paddingHorizontal: 28,
        justifyContent: "flex-start",
    },
    header: {
        alignItems: "center",
        marginBottom: 20,
    },
    image: {
        width: 160,
        height: 160,
        marginBottom: 10,
        borderRadius: 25,
        resizeMode: "contain",
    },
    title: {
        fontSize: 24,
        fontWeight: "700",
        color: "#2d3647",
        marginBottom: 6,
    },
    subtitle: {
        fontSize: 14,
        color: "#69707a",
    },
    messageContainer: {
        backgroundColor: "rgba(255,255,255,0.95)",
        borderRadius: 22,
        paddingHorizontal: 20,
        paddingVertical: 28,
        shadowColor: "#052D73",
        shadowOffset: {
            width: 0,
            height: 12,
        },
        shadowOpacity: 0.25,
        shadowRadius: 18,
        elevation: 12,
        alignItems: "center",
    },
    iconContainer: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: `${BrandColors.primary}15`,
        justifyContent: "center",
        alignItems: "center",
        marginBottom: 16,
    },
    messageTitle: {
        fontSize: 18,
        fontWeight: "700",
        color: "#111827",
        marginBottom: 12,
        textAlign: "center",
    },
    messageText: {
        fontSize: 14,
        color: "#6B7280",
        textAlign: "center",
        lineHeight: 20,
        marginBottom: 16,
    },
    infoBox: {
        flexDirection: "row",
        backgroundColor: `${BrandColors.primary}10`,
        borderLeftWidth: 3,
        borderLeftColor: BrandColors.primary,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginTop: 8,
    },
    infoIcon: {
        marginRight: 10,
        marginTop: 2,
    },
    infoText: {
        flex: 1,
        fontSize: 12,
        color: "#374151",
        lineHeight: 16,
    },
    logoutButton: {
        marginTop: 24,
        backgroundColor: BrandColors.primary,
        height: 54,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
        shadowColor: BrandColors.dark,
        shadowOffset: {
            width: 0,
            height: 8,
        },
        shadowOpacity: 0.35,
        shadowRadius: 12,
        elevation: 8,
    },
    logoutButtonText: {
        color: "#FFFFFF",
        fontSize: 16,
        fontWeight: "700",
        letterSpacing: 0.8,
    },
    logoutButtonDisabled: {
        opacity: 0.65,
    },
    footer: {
        paddingVertical: 16,
        paddingHorizontal: 20,
        alignItems: "center",
        justifyContent: "center",
        marginTop: "auto",
    },
    copyright: {
        color: "#eceaea7c",
        fontSize: 13,
        fontWeight: "700",
    },
    rights: {
        color: "#eceaea7c",
        fontSize: 12,
        marginTop: 2,
        fontWeight: "700",
    },
});
