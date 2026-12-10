import { BrandColors } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastsContext';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { router, useFocusEffect } from 'expo-router';
import { createElement, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, SectionList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AppSearchBar from '../../components/app-search-bar';
import OrderCard from '../../components/OrderCard';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { normalizeString } from '../../lib/utils/string';
import { isCountedOrder, orderSaleAmount, parseOrderDiscount } from '../../lib/utils/orderSales';
import { limaDateKey, orderDateKey } from '../../lib/utils/orderDates';
import { getOrders, changeOrderStatus } from '../../services/database';
import { OrderWithDetails } from '../../types';

const formatDateInputValue = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const dateFromCalendarKey = (key: string) => {
    const [year, month, day] = key.split('-').map(Number);
    return new Date(year, month - 1, day);
};

export default function OrderScreen() {
    const { role, session } = useAuth();
    const [orders, setOrders] = useState<OrderWithDetails[]>([]);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const debouncedQuery = useDebouncedValue(searchQuery.trim(), 250);
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
    const [showSellerPicker, setShowSellerPicker] = useState(false);
    const [statusOrder, setStatusOrder] = useState<OrderWithDetails | null>(null);
    const [finalStatus, setFinalStatus] = useState<'partial' | 'rejected' | null>(null);
    const [discountInput, setDiscountInput] = useState('');
    const [savingStatus, setSavingStatus] = useState(false);
    const {showToast} = useToast();
    const previewDiscount = statusOrder ? parseOrderDiscount(discountInput, statusOrder.total) : null;
    const canFilterSellers = role === 'admin' || role === 'supervisor';
    const sellerIdFilter = canFilterSellers
        ? undefined
        : session?.user?.id;

    const loadOrders = useCallback(async () => {
        if (!sellerIdFilter && role !== 'admin' && role !== 'supervisor') {
            setOrders([]);
            return;
        }

        setRefreshing(true);
        try {
            const data = await getOrders({ sellerId: sellerIdFilter });
            setOrders(data);
        } catch (error) {
            showToast('No se pudieron cargar los pedidos', 'error');
            console.error(error);
        } finally {
            setRefreshing(false);
        }
    }, [role, sellerIdFilter, showToast]);

    // Recargar cuando la pantalla recibe foco
    useFocusEffect(
        useCallback(() => {
            loadOrders();
        }, [loadOrders])
    );

    const sellers = useMemo(() => {
        const sellersById = new Map<string, { id: string; name: string }>();
        for (const order of orders) {
            if (!sellersById.has(order.seller_id)) {
                sellersById.set(order.seller_id, {
                    id: order.seller_id,
                    name: order.seller_name || 'Sin nombre',
                });
            }
        }
        return Array.from(sellersById.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [orders]);
    const selectedSeller = sellers.find((seller) => seller.id === selectedSellerId);

    // Filtrado optimizado con useMemo
    const ordersMatchingFilters = useMemo(() => {
        let result = orders;
        const dateStr = selectedDate ? formatDateInputValue(selectedDate) : limaDateKey(new Date());
        result = result.filter(order => orderDateKey(order) === dateStr);

        // Filtro por búsqueda (nombre o código de cliente)
        if (debouncedQuery) {
            const qNorm = normalizeString(debouncedQuery);
            result = result.filter(order => {
                const name = normalizeString(order.customer_name || '');
                const cod = order.customer_cod.toString();
                return name.includes(qNorm) || cod.includes(qNorm);
            });
        }

        return result;
    }, [orders, selectedDate, debouncedQuery]);

    const sellerOrderCounts = useMemo(() => {
        const counts = new Map<string, number>();
        for (const order of ordersMatchingFilters) {
            if (!isCountedOrder(order)) continue;
            counts.set(order.seller_id, (counts.get(order.seller_id) ?? 0) + 1);
        }
        return counts;
    }, [ordersMatchingFilters]);

    const filteredOrders = useMemo(() => (
        canFilterSellers && selectedSellerId
            ? ordersMatchingFilters.filter(order => order.seller_id === selectedSellerId)
            : ordersMatchingFilters
    ), [ordersMatchingFilters, canFilterSellers, selectedSellerId]);
    const sellerFilterName = selectedSeller?.name || (selectedSellerId ? 'Vendedor seleccionado' : 'Todos los vendedores');
    const sellerFilterCount = selectedSellerId
        ? (sellerOrderCounts.get(selectedSellerId) ?? 0)
        : ordersMatchingFilters.filter(isCountedOrder).length;

    const handleDateChange = (event: any, date?: Date) => {
        if (Platform.OS === 'android') {
            setShowDatePicker(false);
        }
        if (event?.type !== 'set' || !date) {
            return;
        }

        if (date) {
            setSelectedDate(date);
            if (Platform.OS === 'ios') {
                setShowDatePicker(false);
            }
        }
    };

    const selectToday = () => {
        setSelectedDate(null);
    };

    // Agrupar pedidos filtrados por vendedor
    const sections = useMemo(() => {
        const groups = new Map<string, { title: string; data: OrderWithDetails[] }>();
        for (const order of filteredOrders) {
            if (!groups.has(order.seller_id)) {
                groups.set(order.seller_id, { title: order.seller_name || 'Sin vendedor', data: [] });
            }
            groups.get(order.seller_id)!.data.push(order);
        }
        return Array.from(groups.values());
    }, [filteredOrders]);

    const handleFinalStatus = async () => {
        if (!statusOrder || !finalStatus || savingStatus) return;
        const discount = finalStatus === 'partial' ? parseOrderDiscount(discountInput, statusOrder.total) : 0;
        if (discount === null) {
            showToast('Ingresa un descuento válido entre 0 y el total original, con hasta dos decimales', 'error');
            return;
        }
        setSavingStatus(true);
        try {
            await changeOrderStatus(statusOrder.id, finalStatus, discount);
            setStatusOrder(null);
            showToast('Estado del pedido actualizado', 'success');
            await loadOrders();
        } catch (error) {
            showToast(error instanceof Error ? error.message : 'No se pudo actualizar el pedido', 'error');
        } finally {
            setSavingStatus(false);
        }
    };

    const renderOrder = ({ item }: { item: OrderWithDetails }) => (
        <OrderCard
            item={item}
            onStatusChange={role === 'admin' && item.status === 'pending' ? async () => {
                try {
                    if (!session?.user?.id) throw new Error('No hay sesión activa');
                    await changeOrderStatus(item.id, 'in_system');
                    showToast('Pedido enviado al sistema', 'success');
                    await loadOrders();
                } catch (error) {
                    showToast(error instanceof Error ? error.message : 'No se pudo enviar el pedido al sistema', 'error');
                }
            } : canFilterSellers && item.status === 'in_system' ? () => {
                setFinalStatus(null);
                setDiscountInput('');
                setStatusOrder(item);
            } : undefined}
            onPress={() => router.push({
                pathname: '/detailOrder',
                params: { order: JSON.stringify(item) },
            })}
        />
    );

    const renderSectionHeader = ({ section }: { section: { title: string; data: OrderWithDetails[] } }) => (
        <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionCount}>{section.data.filter(isCountedOrder).length} pedidos</Text>
        </View>
    );
    return (
        <View style={styles.container}>
            <Modal visible={!!statusOrder} transparent animationType="fade" onRequestClose={() => {
                if (!savingStatus) setStatusOrder(null);
            }}>
                <View style={styles.modalOverlay}>
                    <View style={styles.sellerModalCard}>
                        <Text style={styles.modalTitle}>Cerrar pedido</Text>
                        <Text style={styles.statusHelp}>Selecciona un estado final. Esta acción no se puede deshacer.</Text>
                        {(['partial', 'rejected'] as const).map((value) => (
                            <TouchableOpacity key={value} style={styles.sellerOption} onPress={() => setFinalStatus(value)}
                                disabled={savingStatus} accessibilityRole="button"
                                accessibilityState={{ selected: finalStatus === value }}>
                                <Text style={styles.sellerOptionText}>{value === 'partial' ? 'Parcial' : 'Rechazado'}</Text>
                                {finalStatus === value && <Ionicons name="checkmark" size={20} color={BrandColors.primary} />}
                            </TouchableOpacity>
                        ))}
                        {statusOrder && finalStatus === 'partial' && (
                            <View style={styles.discountSection}>
                                <Text>Total original: S/ {statusOrder.total.toFixed(2)}</Text>
                                <Text>Importe a descontar</Text>
                                <TextInput
                                    style={styles.discountInput}
                                    value={discountInput}
                                    onChangeText={setDiscountInput}
                                    keyboardType="decimal-pad"
                                    placeholder="0.00"
                                    accessibilityLabel="Importe a descontar"
                                    editable={!savingStatus}
                                />
                                <Text>Total contabilizado: {previewDiscount === null
                                    ? '—'
                                    : `S/ ${orderSaleAmount({ total: statusOrder.total, status: 'partial', discount: previewDiscount }).toFixed(2)}`}</Text>
                            </View>
                        )}
                        <View style={styles.statusActions}>
                            <TouchableOpacity onPress={() => setStatusOrder(null)} disabled={savingStatus} style={styles.statusCancel}>
                                <Text>Volver</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleFinalStatus} disabled={!finalStatus || savingStatus}
                                style={[styles.statusConfirm, (!finalStatus || savingStatus) && { opacity: 0.5 }]}>
                                {savingStatus ? <ActivityIndicator color="#fff" /> : <Text style={styles.statusConfirmText}>Confirmar</Text>}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
            <View style={styles.topFiltersRow}>
                <AppSearchBar
                    placeholder="Buscar pedidos..."
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    containerStyle={styles.searchBarInline}
                />

                {Platform.OS === 'web' ? (
                    createElement('input', {
                        type: 'date',
                        'aria-label': 'Seleccionar fecha',
                        value: selectedDate ? formatDateInputValue(selectedDate) : limaDateKey(new Date()),
                        max: limaDateKey(new Date()),
                        onChange: (event) => {
                            const [year, month, day] = event.currentTarget.value.split('-').map(Number);
                            if (year && month && day) {
                                setSelectedDate(new Date(year, month - 1, day));
                            }
                        },
                        style: {
                            width: 150,
                            height: 44,
                            padding: '0 8px',
                            border: '1px solid #e2e8f0',
                            borderRadius: 12,
                            backgroundColor: '#fff',
                            color: '#374151',
                            fontSize: 14,
                        },
                    })
                ) : (
                    <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => setShowDatePicker(true)}
                        accessibilityLabel="Seleccionar fecha"
                    >
                        <Ionicons name="calendar-outline" size={18} color="#6b7280" />
                    </TouchableOpacity>
                )}
            </View>

            {/* Filtros por fecha */}
            <View style={styles.dateFilterContainer}>
                <TouchableOpacity style={styles.todayButton} onPress={selectToday}>
                    <Ionicons name="today-outline" size={16} color={BrandColors.primary} />
                    <Text style={styles.todayButtonText}>Hoy</Text>
                </TouchableOpacity>
                {canFilterSellers && (
                    <TouchableOpacity
                        style={styles.sellerFilterButton}
                        onPress={() => setShowSellerPicker(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Filtrar por vendedor: ${sellerFilterName}, ${sellerFilterCount} pedidos`}
                    >
                        <Ionicons name="people-outline" size={16} color={BrandColors.primary} />
                        <Text style={styles.sellerFilterText} numberOfLines={1}>
                            {sellerFilterName}
                        </Text>
                        <Text style={styles.sellerFilterText}>({sellerFilterCount})</Text>
                        <Ionicons name="chevron-down" size={16} color={BrandColors.primary} />
                    </TouchableOpacity>
                )}
            </View>

            {canFilterSellers && (
                <Modal visible={showSellerPicker} transparent animationType="fade" onRequestClose={() => setShowSellerPicker(false)}>
                    <View style={styles.modalOverlay}>
                        <View style={styles.sellerModalCard}>
                            <View style={styles.sellerModalHeader}>
                                <Text style={styles.modalTitle}>Filtrar por vendedor</Text>
                                <TouchableOpacity onPress={() => setShowSellerPicker(false)} accessibilityRole="button" accessibilityLabel="Cerrar">
                                    <Ionicons name="close" size={24} color="#6b7280" />
                                </TouchableOpacity>
                            </View>
                            <TouchableOpacity
                                style={styles.sellerOption}
                                onPress={() => {
                                    setSelectedSellerId(null);
                                    setShowSellerPicker(false);
                                }}
                                accessibilityRole="button"
                                accessibilityState={{ selected: selectedSellerId === null }}
                            >
                                <Text style={styles.sellerOptionText}>Todos los vendedores ({ordersMatchingFilters.filter(isCountedOrder).length})</Text>
                                {selectedSellerId === null && <Ionicons name="checkmark" size={20} color={BrandColors.primary} />}
                            </TouchableOpacity>
                            <FlatList
                                data={sellers}
                                keyExtractor={(seller) => seller.id}
                                keyboardShouldPersistTaps="handled"
                                renderItem={({ item }) => (
                                    <TouchableOpacity
                                        style={styles.sellerOption}
                                        onPress={() => {
                                            setSelectedSellerId(item.id);
                                            setShowSellerPicker(false);
                                        }}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: selectedSellerId === item.id }}
                                    >
                                        <Text style={styles.sellerOptionText}>{item.name} ({sellerOrderCounts.get(item.id) ?? 0})</Text>
                                        {selectedSellerId === item.id && <Ionicons name="checkmark" size={20} color={BrandColors.primary} />}
                                    </TouchableOpacity>
                                )}
                                ListEmptyComponent={<Text style={styles.sellerEmptyText}>No se encontraron vendedores con pedidos</Text>}
                            />
                        </View>
                    </View>
                </Modal>
            )}

            {Platform.OS !== 'web' && showDatePicker && (
                <DateTimePicker
                    value={selectedDate || dateFromCalendarKey(limaDateKey(new Date()))}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={handleDateChange}
                    maximumDate={dateFromCalendarKey(limaDateKey(new Date()))}
                />
            )}

            <SectionList
                sections={sections}
                renderItem={renderOrder}
                renderSectionHeader={renderSectionHeader}
                keyExtractor={(item) => item.id}
                refreshing={refreshing}
                onRefresh={loadOrders}
                initialNumToRender={8}
                windowSize={21}
                removeClippedSubviews={true}
                stickySectionHeadersEnabled={false}
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <Ionicons name="receipt-outline" size={64} color="#d1d5db" />
                        <Text style={styles.emptyText}>{canFilterSellers ? 'No hay pedidos para mostrar' : 'No hay pedidos registrados'}</Text>
                        <Text style={styles.emptySubtext}>
                            {canFilterSellers ? 'Prueba con otra fecha, vendedor o búsqueda' : 'Presiona el botón + para agregar uno'}
                        </Text>
                    </View>
                }
                contentContainerStyle={sections.length === 0 ? styles.emptyContainer : styles.listContent}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    statusHelp: { color: '#64748b', marginTop: 8, marginBottom: 8 },
    discountSection: { gap: 8, marginTop: 12 },
    discountInput: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 10, color: '#111827' },
    statusActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 20 },
    statusCancel: { padding: 10 },
    statusConfirm: { backgroundColor: BrandColors.primary, borderRadius: 8, padding: 10 },
    statusConfirmText: { color: '#fff', fontWeight: '600' },
    container: {
        flex: 1,
        backgroundColor: '#fff',
        paddingBottom: 10
    },
    listContent: {
        padding: 16,
        marginBottom: 70
    },
    card: {
        backgroundColor: '#fff',
        marginBottom: 12,
        padding: 12,
        borderRadius: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 8,
    },
    customerInfo: {
        flex: 1,
        marginRight: 12,
    },
    customerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    customerName: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
        flex: 1,
    },
    customerCode: {
        fontSize: 12,
        fontWeight: '600',
        color: '#6b7280',
        backgroundColor: '#f3f4f6',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },
    address: {
        fontSize: 12,
        color: '#6b7280',
        lineHeight: 16,
    },
    total: {
        fontSize: 16,
        fontWeight: '700',
        color: '#16a34a',
    },
    divider: {
        height: 1,
        backgroundColor: '#e5e7eb',
        marginBottom: 8,
    },
    productsSection: {
        marginBottom: 8,
    },
    productItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 6,
        gap: 8,
    },
    productQty: {
        fontSize: 12,
        color: '#6b7280',
        fontWeight: '600',
        minWidth: 25,
    },
    productName: {
        fontSize: 12,
        fontWeight: '500',
        color: '#111827',
        flex: 1,
    },
    productPrice: {
        fontSize: 12,
        fontWeight: '600',
        color: '#111827',
        minWidth: 70,
        textAlign: 'right',
    },
    /* note expand styles removed */
    noteSnippet: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff7ed',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        marginTop: 8,
        borderLeftWidth: 4,
        borderLeftColor: '#f59e0b',
    },
    noteSnippetText: {
        fontSize: 13,
        color: '#92400e',
        marginLeft: 4,
        flex: 1,
    },
    empty: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 40,
    },
    emptyContainer: {
        flexGrow: 1,
        justifyContent: 'center',
        padding: 16,
    },
    emptyText: {
        marginTop: 16,
        fontSize: 18,
        fontWeight: '600',
        color: '#6b7280',
    },
    emptySubtext: {
        marginTop: 8,
        fontSize: 14,
        color: '#9ca3af',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#e0e7ff',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        marginBottom: 8,
        gap: 6,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1e40af',
        flex: 1,
    },
    sectionCount: {
        fontSize: 12,
        fontWeight: '600',
        color: '#3b82f6',
    },
    dateFilterContainer: {
        flexDirection: 'row',
        paddingHorizontal: 15,
        minHeight: 36,
        marginBottom: 8,
        gap: 8,
        alignItems: 'center',
    },
    todayButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#dbeafe',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    todayButtonText: {
        color: BrandColors.primary,
        fontSize: 13,
        fontWeight: '700',
    },
    sellerFilterButton: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
        gap: 5,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#dbeafe',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    sellerFilterText: {
        color: BrandColors.primary,
        fontSize: 13,
        fontWeight: '700',
        flexShrink: 1,
    },
    sellerModalCard: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '75%',
        backgroundColor: '#fff',
        borderRadius: 14,
        padding: 16,
    },
    sellerModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    sellerOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#e5e7eb',
        gap: 8,
    },
    sellerOptionText: {
        color: '#111827',
        fontSize: 14,
        flex: 1,
    },
    sellerEmptyText: {
        color: '#6b7280',
        fontSize: 14,
        paddingVertical: 16,
        textAlign: 'center',
    },
    scopeButtonsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    topFiltersRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 15,
        paddingTop: 14,
        marginBottom: 12,
    },
    searchBarInline: {
        flex: 1,
        marginHorizontal: 0,
        marginBottom: 0,
        backgroundColor: '#fff',
        borderColor: '#e2e8f0',
        borderRadius: 12,
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
        elevation: 1,
    },
    iconButton: {
        width: 44,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
        elevation: 1,
    },
    scopeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        marginBottom: 10,
        borderRadius: 8,
        borderWidth: 1,
        gap: 6,
    },
    scopeButtonActive: {
        backgroundColor: BrandColors.primary,
        borderColor: BrandColors.primary,
    },
    scopeButtonInactive: {
        backgroundColor: '#fff',
        borderColor: BrandColors.primary,
    },
    scopeButtonText: {
        fontSize: 13,
        fontWeight: '600',
    },
    scopeButtonTextActive: {
        color: '#fff',
    },
    scopeButtonTextInactive: {
        color: BrandColors.primary,
    },
    rightFiltersGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 1,
    },
    dateInfoText: {
        fontSize: 12,
        color: '#475569',
        fontWeight: '500',
    },
    totalPedidosText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#111827',
    },
    clearButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fef2f2',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#fecaca',
        gap: 4,
    },
    clearButtonText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#ef4444',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    modalCard: {
        width: '100%',
        maxWidth: 420,
        backgroundColor: '#fff',
        borderRadius: 14,
        padding: 16,
        gap: 10,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
    },
    modalSubtitle: {
        fontSize: 13,
        color: '#6b7280',
    },
    modalInput: {
        borderWidth: 1,
        borderColor: '#d1d5db',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        minHeight: 110,
        textAlignVertical: 'top',
        color: '#111827',
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
    },
    modalButton: {
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    cancelModalButton: {
        backgroundColor: '#f3f4f6',
    },
    saveModalButton: {
        backgroundColor: BrandColors.primary,
    },
    cancelModalText: {
        color: '#374151',
        fontWeight: '600',
        fontSize: 14,
    },
    saveModalText: {
        color: '#fff',
        fontWeight: '600',
        fontSize: 14,
    },
    disabledModalButton: {
        opacity: 0.6,
    },
});