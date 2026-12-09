import { BrandColors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { getOtaVersion } from '@/lib/utils/otaVersion';
import { useToast } from '@/contexts/ToastsContext';
import { checkForUpdates } from '@/services/updates';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const formatDate = (value?: string) => {
  if (!value) {
    return 'No disponible';
  }

  const parsedDate = new Date(value);
  if (Number.isNaN(parsedDate.getTime())) {
    return 'No disponible';
  }

  return parsedDate.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export default function AboutScreen() {
  const { showToast } = useToast();
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateCheckStatus, setUpdateCheckStatus] = useState<'idle' | 'checking' | 'available' | 'up-to-date' | 'error'>('idle');
  const [updateError, setUpdateError] = useState<string | null>(null);

  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const otaVersion = getOtaVersion(Constants.expoConfig?.extra) || appVersion;
  
  const handleCheckUpdates = useCallback(async () => {
    if (checkingUpdates) return;

    setCheckingUpdates(true);
    setUpdateCheckStatus('checking');
    setUpdateError(null);

    try {
      const result = await checkForUpdates();

      if (result.error) {
        throw new Error(result.error);
      }

      if (result.hasUpdate) {
        setUpdateCheckStatus('available');
        showToast('Hay una actualización disponible', 'success');
      } else {
        setUpdateCheckStatus('up-to-date');
        showToast('Ya tienes la última versión', 'success');
      }
    } catch (error) {
      console.error('Error al verificar actualizaciones:', error);
      setUpdateCheckStatus('error');
      const errorMessage = error instanceof Error ? error.message : 'No se pudo verificar las actualizaciones. Intenta más tarde.';
      setUpdateError(errorMessage);
      showToast(errorMessage, 'error');
    } finally {
      setCheckingUpdates(false);
    }
  }, [checkingUpdates, showToast]);

  const lastUpdateDate = Constants.expoConfig?.extra?.lastUpdateDate || null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Application Icon and Title */}
      <View style={styles.headerSection}>
        <Image
          source={require('@/assets/images/icon-512.png')}
          style={styles.icon}
          contentFit="contain"
        />
        <Text style={styles.appName}>MIKARI</Text>
        <Text style={styles.description}>Gestión y organización de pedidos</Text>
      </View>

      {/* Version Information Card */}
      <View style={styles.infoCard}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Versión instalada</Text>
          <Text style={styles.infoValue}>{appVersion}</Text>
        </View>
        <View style={[styles.infoRow, styles.borderTop]}>
          <Text style={styles.infoLabel}>Actualización instalada</Text>
          <Text style={styles.infoValue}>{otaVersion}</Text>
        </View>
        {lastUpdateDate && (
          <View style={[styles.infoRow, styles.borderTop]}>
            <Text style={styles.infoLabel}>Última actualización</Text>
            <Text style={styles.infoValue}>{formatDate(lastUpdateDate)}</Text>
          </View>
        )}
      </View>

      {/* About Description */}
      <View style={styles.descriptionSection}>
        <Text style={styles.sectionTitle}>Acerca de MIKARI</Text>
        <Text style={styles.descriptionText}>
          MIKARI es una aplicación diseñada para facilitar la gestión y organización de pedidos comerciales. Permite a los vendedores registrar pedidos, consultar clientes y productos, y mantener la información organizada para agilizar el trabajo diario.
          
          Su objetivo es mejorar la coordinación entre vendedores y administración, facilitando el proceso previo al registro de pedidos en el sistema oficial de facturación.
        </Text>
      </View>

      {/* Check Updates Button */}
      <TouchableOpacity
        style={[styles.updateButton, checkingUpdates && styles.updateButtonDisabled]}
        onPress={handleCheckUpdates}
        disabled={checkingUpdates}
        activeOpacity={0.7}
      >
        {checkingUpdates ? (
          <>
            <ActivityIndicator color="#fff" size="small" />
            <Text style={styles.updateButtonText}>Verificando...</Text>
          </>
        ) : (
          <>
            <Ionicons name="cloud-download-outline" size={18} color="#fff" />
            <Text style={styles.updateButtonText}>Comprobar actualizaciones</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Update Status Messages */}
      {updateCheckStatus === 'up-to-date' && (
        <View style={[styles.statusMessage, styles.successMessage]}>
          <Ionicons name="checkmark-circle" size={20} color="#059669" />
          <Text style={styles.successText}>Ya tienes la última versión</Text>
        </View>
      )}

      {updateCheckStatus === 'available' && (
        <View style={[styles.statusMessage, styles.infoMessage]}>
          <Ionicons name="information-circle" size={20} color="#0891b2" />
          <Text style={styles.infoText}>Hay una actualización disponible</Text>
        </View>
      )}

      {updateCheckStatus === 'error' && updateError && (
        <View style={[styles.statusMessage, styles.errorMessage]}>
          <Ionicons name="alert-circle" size={20} color="#b91c1c" />
          <Text style={styles.errorText}>{updateError}</Text>
        </View>
      )}

      {/* Copyright Footer */}
      <View style={styles.footerSection}>
        <Text style={styles.copyright}>© MIKARI 2026</Text>
        <Text style={styles.footerText}>Todos los derechos reservados</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 32,
    paddingTop: 16,
  },
  icon: {
    width: 100,
    height: 100,
    marginBottom: 16,
    borderRadius: 20,
  },
  appName: {
    fontSize: 28,
    fontWeight: '700',
    color: BrandColors.primary,
    marginBottom: 8,
  },
  description: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    fontWeight: '500',
  },
  infoCard: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderRadius: 12,
    borderColor: '#ecedf0',
    padding: 16,
    marginBottom: 24,
    gap: 0,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  borderTop: {
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  infoLabel: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '600',
  },
  descriptionSection: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  descriptionText: {
    fontSize: 14,
    color: '#6b7280',
    lineHeight: 20,
    textAlign: 'justify',
  },
  updateButton: {
    backgroundColor: BrandColors.primary,
    borderRadius: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 16,
  },
  updateButtonDisabled: {
    opacity: 0.7,
  },
  updateButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  statusMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginBottom: 16,
  },
  successMessage: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#d1fae5',
  },
  successText: {
    color: '#059669',
    fontSize: 14,
    fontWeight: '500',
  },
  infoMessage: {
    backgroundColor: '#ecf9ff',
    borderWidth: 1,
    borderColor: '#cffafe',
  },
  infoText: {
    color: '#0891b2',
    fontSize: 14,
    fontWeight: '500',
  },
  errorMessage: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fee2e2',
  },
  errorText: {
    color: '#b91c1c',
    fontSize: 14,
    fontWeight: '500',
  },
  footerSection: {
    alignItems: 'center',
    marginTop: 32,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  copyright: {
    fontSize: 14,
    fontWeight: '600',
    color: BrandColors.primary,
    marginBottom: 4,
  },
  footerText: {
    fontSize: 12,
    color: '#9ca3af',
  },
});
