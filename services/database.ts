// services/database.ts
import { supabase } from "../lib/supabase";
import { encodeOrderObservation } from "../lib/utils/orderObservation";
import { orderSaleAmount } from "../lib/utils/orderSales";
import { addCalendarDays, isInOrderWeek, limaDateKey, orderDateKey, orderWeekBounds } from "../lib/utils/orderDates";
import {
    Customer,
    NewOrder,
    Order,
    OrderStatus,
    Presentation,
    Product,
    ProductWithPresentations,
    SellerWeeklySales,
    UpdateOrder,
    User,
    WeeklySales,
} from "../types";

const normalizeText = (text: string): string => {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
};

// ==========================================
// FUNCIONES PARA CLIENTES (CUSTOMERS)
// ==========================================

/**
 * Obtiene todos los clientes
 */
export const getCustomers = async (): Promise<Customer[]> => {
  try {
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Error al obtener clientes:", error);
    throw error;
  }
};

/**
 * Obtiene clientes paginados con búsqueda server-side
 */
export const getCustomersPaginated = async (
  page: number,
  pageSize: number,
  search?: string,
  role?: string,
  activeFilter?: boolean,
): Promise<{ data: Customer[]; hasMore: boolean }> => {
  let query = supabase.from("customers").select("*", { count: "exact" });

  if (role !== "admin" && role !== "supervisor") {
    query = query.eq("is_active", true);
  } else if (activeFilter !== undefined) {
    query = query.eq("is_active", activeFilter);
  }

  if (search && search.trim()) {
    const term = search.trim();
    if (/^\d+$/.test(term)) {
      query = query.or(`name.ilike.%${term}%,cod_customer.eq.${term}`);
    } else {
      query = query.ilike("name", `%${term}%`);
    }
  }

  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await query
    .order("name", { ascending: true })
    .range(from, to);

  if (error) throw error;

  // Aplicar filtro normalizador en client-side para búsquedas de texto
  let filteredData = data || [];
  if (search && search.trim() && !/^\d+$/.test(search.trim())) {
    const normalizedSearch = normalizeText(search.trim());
    filteredData = filteredData.filter((item) =>
      normalizeText(item.name).includes(normalizedSearch),
    );
  }

  return {
    data: filteredData,
    hasMore: (count ?? 0) > to + 1,
  };
};

/**
 * Busca clientes por nombre o código (para modales de selección)
 */
export const searchCustomers = async (
  term: string,
  page: number = 0,
  pageSize: number = 50,
): Promise<{ data: Customer[]; hasMore: boolean }> => {
  try {
    const trimmed = term.trim();
    if (!trimmed) return { data: [], hasMore: false };

    let query = supabase
      .from("customers")
      .select("*", { count: "exact" })
      .eq("is_active", true);

    const isNumeric = /^\d+$/.test(trimmed);
    if (isNumeric) {
      query = query.or(`name.ilike.%${trimmed}%,cod_customer.eq.${trimmed}`);
    } else {
      query = query.ilike("name", `%${trimmed}%`);
    }

    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count } = await query
      .order("name", { ascending: true })
      .range(from, to);

    if (error) throw error;

    // Aplicar filtro normalizador en client-side para búsquedas de texto
    let filteredData = data || [];
    if (!isNumeric) {
      const normalizedTerm = normalizeText(trimmed);
      filteredData = filteredData.filter((item) =>
        normalizeText(item.name).includes(normalizedTerm),
      );
    }

    return {
      data: filteredData,
      hasMore: (count ?? 0) > to + 1,
    };
  } catch (error) {
    console.error("Error al buscar clientes:", error);
    throw error;
  }
};

/**
 * Crea o actualiza un cliente
 */
export const saveCustomer = async (
  customer: Partial<Customer>,
): Promise<Customer> => {
  try {
    // Si tiene ID, actualiza. Si no, crea nuevo
    if (customer.id) {
      const { data, error } = await supabase
        .from("customers")
        .update({
          name: customer.name,
          ruc: customer.ruc,
          address: customer.address,
          district: customer.district,
          phone: customer.phone,
          updated_at: new Date().toISOString(),
        })
        .eq("id", customer.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } else {
      const { data, error } = await supabase
        .from("customers")
        .insert({
          name: customer.name,
          ruc: customer.ruc,
          address: customer.address,
          district: customer.district,
          phone: customer.phone,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    }
  } catch (error) {
    console.error("Error al guardar cliente:", error);
    throw error;
  }
};

/**
 * Inhabilita un cliente (soft delete)
 */
export const deleteCustomer = async (id: string): Promise<void> => {
  try {
    const { error } = await supabase
      .from("customers")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw error;
  } catch (error) {
    console.error("Error al inhabilitar cliente:", error);
    throw error;
  }
};

/**
 * Habilita un cliente dado de baja
 */
export const activateCustomer = async (id: string): Promise<void> => {
  try {
    const { error } = await supabase
      .from("customers")
      .update({ is_active: true, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw error;
  } catch (error) {
    console.error("Error al habilitar cliente:", error);
    throw error;
  }
};

// ==========================================
// FUNCIONES PARA VENDEDOR FAVORITOS
// ==========================================

/**
 * Obtiene los IDs de clientes favoritos para un usuario en un día de la semana específico
 */
export const getFavoriteCustomerIds = async (
  usuarioId: string,
  diaSemana: number,
): Promise<string[]> => {
  try {
    const { data, error } = await supabase
      .from("vendedor_favoritos")
      .select("cliente_id")
      .eq("usuario_id", usuarioId)
      .eq("dia_semana", diaSemana);

    if (error) throw error;
    return (data || []).map((row: { cliente_id: string }) => row.cliente_id);
  } catch (error) {
    console.error("Error al obtener clientes favoritos:", error);
    throw error;
  }
};

/**
 * Alterna (toggle) el estado de favorito de un cliente para un usuario en un día determinado.
 * Operación idempotente: si existe se elimina; si no, se inserta.
 * Devuelve true si quedó como favorito, o false si se eliminó.
 */
export const toggleFavoriteCustomer = async (
  usuarioId: string,
  clienteId: string,
  diaSemana: number,
): Promise<boolean> => {
  try {
    // Verificar si ya existe
    const { data: existing, error: selectError } = await supabase
      .from("vendedor_favoritos")
      .select("id")
      .eq("usuario_id", usuarioId)
      .eq("cliente_id", clienteId)
      .eq("dia_semana", diaSemana)
      .maybeSingle();

    if (selectError) throw selectError;

    if (existing) {
      // Si existe, eliminarlo
      const { error: deleteError } = await supabase
        .from("vendedor_favoritos")
        .delete()
        .eq("id", existing.id);

      if (deleteError) throw deleteError;
      return false;
    } else {
      // Si no existe, insertarlo
      const { error: insertError } = await supabase
        .from("vendedor_favoritos")
        .insert({
          usuario_id: usuarioId,
          cliente_id: clienteId,
          dia_semana: diaSemana,
        });

      if (insertError) throw insertError;
      return true;
    }
  } catch (error) {
    console.error("Error en toggleFavoriteCustomer:", error);
    throw error;
  }
};

/**
 * Obtiene los clientes favoritos de un vendedor para un día de la semana específico,
 * con soporte para búsqueda de texto opcional.
 */
export const getFavoriteCustomers = async (
  usuarioId: string,
  diaSemana: number,
  search?: string,
): Promise<Customer[]> => {
  try {
    const favoriteIds = await getFavoriteCustomerIds(usuarioId, diaSemana);
    if (favoriteIds.length === 0) return [];

    let query = supabase
      .from("customers")
      .select("*")
      .in("id", favoriteIds)
      .eq("is_active", true);

    if (search && search.trim()) {
      const term = search.trim();
      if (/^\d+$/.test(term)) {
        query = query.or(`name.ilike.%${term}%,cod_customer.eq.${term}`);
      } else {
        query = query.ilike("name", `%${term}%`);
      }
    }

    const { data, error } = await query.order("name", { ascending: true });
    if (error) throw error;

    let filteredData = data || [];
    if (search && search.trim() && !/^\d+$/.test(search.trim())) {
      const normalizedSearch = normalizeText(search.trim());
      filteredData = filteredData.filter((item) =>
        normalizeText(item.name).includes(normalizedSearch),
      );
    }

    return filteredData;
  } catch (error) {
    console.error("Error al obtener lista de clientes favoritos:", error);
    throw error;
  }
};

// ==========================================
// FUNCIONES PARA PRODUCTOS (PRODUCTS)
// ==========================================

/**
 * Obtiene todos los productos
 */
export const getProducts = async (): Promise<Product[]> => {
  try {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Error al obtener productos:", error);
    throw error;
  }
};

/**
 * Obtiene productos paginados con búsqueda server-side
 */
export const getProductsPaginated = async (
  page: number,
  pageSize: number,
  search?: string,
  role?: string,
  activeFilter?: boolean,
): Promise<{ data: ProductWithPresentations[]; hasMore: boolean }> => {
  await supabase.auth.getSession();

  let query = supabase
    .from("products")
    .select("*, presentations(*)", { count: "exact" });

  if (role !== "admin" && role !== 'supervisor') {
    query = query.eq("is_active", true);
  } else if (activeFilter !== undefined) {
    query = query.eq("is_active", activeFilter);
  }

  if (search && search.trim()) {
    query = query.ilike("name", `%${search.trim()}%`);
  }

  const from = page * pageSize;
  const to = from + pageSize - 1;

  const { data, error, count } = await query
    .order("name", { ascending: true })
    .range(from, to);

  if (error) throw error;

  // Ordenar presentaciones: default primero
  const products = (data || []).map((p: any) => ({
    ...p,
    presentations: (p.presentations || []).sort(
      (a: Presentation, b: Presentation) =>
        a.is_default === b.is_default ? 0 : a.is_default ? -1 : 1,
    ),
  }));

  // Aplicar filtro normalizador en client-side para búsquedas de texto
  let filteredProducts = products;
  if (search && search.trim()) {
    const normalizedSearch = normalizeText(search.trim());
    filteredProducts = filteredProducts.filter((item) =>
      normalizeText(item.name).includes(normalizedSearch),
    );
  }

  return {
    data: filteredProducts,
    hasMore: (count ?? 0) > to + 1,
  };
};

/**
 * Crea o actualiza un producto
 */
export const saveProduct = async (
  product: Partial<Product>,
): Promise<Product> => {
  try {
    if (product.id) {
      const { data, error } = await supabase
        .from("products")
        .update({
          name: product.name,
          price: product.price,
          image_url: product.image_url,
        })
        .eq("id", product.id)
        .select()
        .single();

      if (error) throw error;
      return data;
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert({
          name: product.name,
          price: product.price,
          image_url: product.image_url,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    }
  } catch (error) {
    console.error("Error al guardar producto:", error);
    throw error;
  }
};

/**
 * Inhabilita un producto (soft delete)
 */
export const deleteProduct = async (id: string): Promise<void> => {
  try {
    const { error } = await supabase
      .from("products")
      .update({ is_active: false })
      .eq("id", id);

    if (error) throw error;
  } catch (error) {
    console.error("Error al inhabilitar producto:", error);
    throw error;
  }
};

/**
 * Habilita un producto dado de baja
 */
export const activateProduct = async (id: string): Promise<void> => {
  try {
    const { error } = await supabase
      .from("products")
      .update({ is_active: true })
      .eq("id", id);

    if (error) throw error;
  } catch (error) {
    console.error("Error al habilitar producto:", error);
    throw error;
  }
};

// ==========================================
// FUNCIONES PARA PRESENTACIONES (PRESENTATIONS)
// ==========================================

/**
 * Obtiene las presentaciones de un producto
 */
export const getPresentationsByProduct = async (
  productId: string,
): Promise<Presentation[]> => {
  try {
    const { data, error } = await supabase
      .from("presentations")
      .select("*")
      .eq("product_id", productId)
      .order("is_default", { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Error al obtener presentaciones:", error);
    throw error;
  }
};

/**
 * Guarda las presentaciones de un producto (reemplaza todas las existentes)
 */
export const savePresentations = async (
  productId: string,
  presentations: Omit<Presentation, "id" | "product_id" | "created_at">[],
): Promise<Presentation[]> => {
  try {
    // Eliminar presentaciones existentes del producto
    const { error: deleteError } = await supabase
      .from("presentations")
      .delete()
      .eq("product_id", productId);

    if (deleteError) throw deleteError;

    if (presentations.length === 0) return [];

    // Insertar las nuevas presentaciones
    const rows = presentations.map((p) => ({
      product_id: productId,
      name: p.name,
      unit_quantity: p.unit_quantity,
      sale_price: p.sale_price,
      is_default: p.is_default,
    }));

    const { data, error } = await supabase
      .from("presentations")
      .insert(rows)
      .select();

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Error al guardar presentaciones:", error);
    throw error;
  }
};

// ==========================================
// FUNCIONES PARA PEDIDOS (ORDERS)
// ==========================================

/**
 * Obtiene todos los pedidos con información del cliente
 */
export type GetOrdersParams = {
  sellerId?: string;
};

export const getOrders = async (params: GetOrdersParams = {}) => {
  try {
    const { sellerId } = params;

    // Traer pedidos con product_orders y productos relacionados
    let query = supabase
      .from("orders")
      .select(
        `
        *,
        customers (name, address, district, cod_customer, phone),
        users!seller_id (name),
        product_orders (*, products (name))
      `,
      )
      .order("created_at", { ascending: false });

    if (sellerId) {
      query = query.eq("seller_id", sellerId);
    }

    const { data, error } = await query;

    if (error) throw error;

    // Transformar datos para que coincidan con OrderWithDetails
    const transformedData = (data || []).map((order: any) => ({
      ...order,
      customer_name: order.customers?.name || "",
      customer_address: order.customers?.address || "",
      customer_district: order.customers?.district || "",
      customer_cod: order.customers?.cod_customer || 0,
      customer_phone: order.customers?.phone || "",
      seller_name: order.users?.name || "",
      products: (order.product_orders || []).map((po: any) => ({
        ...po,
        product_name: po.products?.name || "Producto desconocido",
      })),
    }));
    return transformedData;
  } catch (error) {
    console.error("Error al obtener pedidos:", error);
    throw error;
  }
};

/**
 * Crea un nuevo pedido con sus productos
 */
export const createOrder = async (order: NewOrder): Promise<Order> => {
  try {
    // 1. Crear el pedido
    const { data: newOrder, error: orderError } = await supabase
      .rpc("create_order_with_products", {
        p_order: { ...order, date: new Date().toISOString() },
      })
      .single();

    if (orderError) throw orderError;
    return newOrder as Order;
  } catch (error) {
    console.error("Error al crear pedido:", error);
    throw error;
  }
};

/**
 * Actualiza un pedido existente y sus productos (solo permitido para el vendedor que lo creó)
 */
export const updateOrder = async (order: UpdateOrder): Promise<void> => {
  try {
    const { error } = await supabase.rpc("update_order_with_products", { p_order: order });
    if (error) throw error;
  } catch (error) {
    console.error("Error al actualizar pedido:", error);
    throw error;
  }
};

/** Marca un pedido como enviado al sistema (solo para administradores). */
export const changeOrderStatus = async (
  orderId: string,
  status: Exclude<OrderStatus, "pending" | "cancelled">,
  discount = 0,
): Promise<void> => {
  const { data, error } = await supabase
    .from("orders")
    .update({ status, discount })
    .eq("id", orderId)
    .eq("status", status === "in_system" ? "pending" : "in_system")
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new Error("El pedido cambió de estado, no existe o no tiene permisos");
  }
};

export const cancelOrder = async (
  orderId: string,
  sellerId?: string,
): Promise<void> => {
  try {
    if (!sellerId) throw new Error("No hay sesión activa");
    const { error } = await supabase.rpc("cancel_order_with_products", { p_order_id: orderId });
    if (error) throw error;
  } catch (error) {
    console.error("Error al cancelar pedido:", error);
    throw error;
  }
};

export const saveOrderObservation = async (
  orderId: string,
  sellerId: string,
  observation: string,
): Promise<void> => {
  const trimmedObservation = observation.trim();
  if (!trimmedObservation) {
    throw new Error("La observación no puede estar vacía");
  }

  try {
    const { data: orderData, error: fetchError } = await supabase
      .from("orders")
      .select("id, seller_id, note, status")
      .eq("id", orderId)
      .eq("seller_id", sellerId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!orderData) {
      throw new Error("No autorizado para observar este pedido");
    }
    if (orderData.status !== "pending") throw new Error("El pedido está cerrado");

    const encodedNote = encodeOrderObservation(
      trimmedObservation,
      new Date().toISOString(),
    );

    const { error: updateError } = await supabase
      .from("orders")
      .update({ note: encodedNote })
      .eq("id", orderId)
      .eq("seller_id", sellerId);

    if (updateError) throw updateError;
  } catch (error) {
    console.error("Error al guardar observación del pedido:", error);
    throw error;
  }
};

/**
 * Obtiene el total vendido en una semana específica (lunes a sábado)
 * para un vendedor específico, con desglose diario.
 * @param sellerId - ID del vendedor
 * @param weekOffset - Desplazamiento de semanas (0 = semana actual, -1 = semana anterior, 1 = siguiente semana)
 */
export const getWeeklySalesTotal = async (
  sellerId: string,
  weekOffset: number = 0,
): Promise<WeeklySales> => {
  const now = new Date();
  const bounds = orderWeekBounds(now, weekOffset);

  const { data, error } = await supabase
    .from("orders")
    .select("total, date, legacy_date_only, status, discount")
    .eq("seller_id", sellerId)
    .neq("status", "rejected")
    .neq("status", "cancelled")
    .gte("date", bounds.queryStart)
    .lt("date", bounds.queryEnd);

  if (error) throw error;

  const orders = (data || []).filter((order) => isInOrderWeek(order, bounds));
  const weekTotal = orders.reduce((sum, o) => sum + orderSaleAmount(o), 0);

  const dayNames = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const daily: WeeklySales["daily"] = [];

  for (let i = 0; i < dayNames.length; i++) {
    const dateStr = addCalendarDays(bounds.startStr, i);
    const dayTotal = orders
      .filter((o) => orderDateKey(o) === dateStr)
      .reduce((sum, o) => sum + orderSaleAmount(o), 0);
    daily.push({ date: dateStr, dayLabel: dayNames[i], total: dayTotal });
  }

  return { total: weekTotal, daily };
};

/**
 * Obtiene el resumen semanal de TODOS los vendedores (para admin).
 * @param weekOffset - Desplazamiento de semanas (0 = semana actual, -1 = semana anterior)
 */
export const getAllSellersWeeklySales = async (
  weekOffset: number = 0,
): Promise<SellerWeeklySales[]> => {
  const now = new Date();
  const bounds = orderWeekBounds(now, weekOffset);

  const { data, error } = await supabase
    .from("orders")
    .select("id, total, date, legacy_date_only, status, discount, seller_id, seller:users!seller_id(id, name)")
    .neq("status", "rejected")
    .neq("status", "cancelled")
    .gte("date", bounds.queryStart)
    .lt("date", bounds.queryEnd);

  if (error) {
    console.error("Error fetching orders for sellers weekly sales:", error);
    throw error;
  }

  const orders = (data || []).filter((order) => isInOrderWeek(order, bounds));
  
  if (orders.length === 0) {
    return [];
  }

  // Agrupar por vendedor
  const sellerMap = new Map<string, { name: string; orders: typeof orders }>();
  for (const order of orders) {
    const id = order.seller_id;
    const sellerData = (order as any).seller;
    const name = sellerData?.name || `Vendedor ${id.substring(0, 8)}`;
    
    if (!sellerMap.has(id)) {
      sellerMap.set(id, { name, orders: [] });
    }
    sellerMap.get(id)!.orders.push(order);
  }

  const dayNames = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const todayStr = limaDateKey(now);

  const result: SellerWeeklySales[] = [];
  for (const [sellerId, { name, orders: sellerOrders }] of sellerMap) {
    const total = sellerOrders.reduce((sum, o) => sum + orderSaleAmount(o), 0);
    const daily: WeeklySales["daily"] = [];
    const todayOrderCount = sellerOrders.filter((o) =>
      orderDateKey(o) === todayStr,
    ).length;

    for (let i = 0; i < dayNames.length; i++) {
      const dateStr = addCalendarDays(bounds.startStr, i);
      const dayTotal = sellerOrders
        .filter((o) => orderDateKey(o) === dateStr)
        .reduce((sum, o) => sum + orderSaleAmount(o), 0);
      daily.push({ date: dateStr, dayLabel: dayNames[i], total: dayTotal });
    }

    result.push({
      sellerId,
      sellerName: name,
      total,
      daily,
      orderCount: todayOrderCount,
    });
  }

  // Ordenar por total descendente
  result.sort((a, b) => b.total - a.total);  
  return result;
};

export const getUsers = async (): Promise<User[]> => {
  try {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Error al obtener usuarios: ", error);
    throw error;
  }
};

export const getUserById = async (userId: string): Promise<User | null> => {
  try {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("id", userId)
      .maybeSingle();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error al obtener usuario por id:", error);
    throw error;
  }
};

export const updateUser = async (
  userId: string,
  updates: Partial<Pick<User, "name" | "phone" | "role" | "is_active">>,
): Promise<User> => {
  try {
    const { data, error } = await supabase
      .from("users")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Error al actualizar usuario:", error);
    throw error;
  }
};

/**
 * Crea la cuenta de acceso en Supabase Auth y el registro de perfil en la tabla `users`.
 * Nota: `supabase.auth.signUp` cambia la sesión activa del cliente al usuario recién creado.
 */
export const createUser = async (user: {
  name: string;
  email: string;
  password: string;
  role: string;
  phone?: string;
  is_active?: boolean;
}): Promise<User> => {
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: user.email,
    password: user.password,
  });

  if (authError || !authData.user) {
    console.error("Error al crear cuenta en Auth:", authError);
    throw authError || new Error("No se pudo crear la cuenta de autenticación");
  }

  try {
    const { data, error } = await supabase
      .from("users")
      .update({
        name: user.name,
        role: user.role,
        phone: user.phone || null,
        is_active: user.is_active ?? true,
      })
      .eq("id", authData.user.id)
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error(
      `Error al crear perfil de usuario en 'users' para auth.uid=${authData.user.id} (cuenta Auth ya creada, usuario huérfano):`,
      error,
    );
    throw error;
  }
};

/**
 * Habilita o deshabilita el acceso de un usuario (soft delete)
 */
export const setUserActive = async (
  id: string,
  isActive: boolean,
): Promise<void> => {
  try {
    const { error } = await supabase
      .from("users")
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw error;
  } catch (error) {
    console.error("Error al actualizar estado de usuario:", error);
    throw error;
  }
};

export type SellerProfileStats = {
  todayOrderCount: number;
  weekOrderCount: number;
  currentWeekTotal: number;
  previousWeekTotal: number;
};

export const getSellerProfileStats = async (
  sellerId: string,
): Promise<SellerProfileStats> => {
  try {
    const now = new Date();
    const currentWeek = orderWeekBounds(now);
    const previousWeek = orderWeekBounds(now, -1);
    const todayStr = limaDateKey(now);

    const [currentWeekResult, previousWeekResult] = await Promise.all([
      supabase
        .from("orders")
        .select("total, date, legacy_date_only, status, discount")
        .eq("seller_id", sellerId)
        .neq("status", "rejected")
        .neq("status", "cancelled")
        .gte("date", currentWeek.queryStart)
        .lt("date", currentWeek.queryEnd),
      supabase
        .from("orders")
        .select("total, date, legacy_date_only, status, discount")
        .eq("seller_id", sellerId)
        .neq("status", "rejected")
        .neq("status", "cancelled")
        .gte("date", previousWeek.queryStart)
        .lt("date", previousWeek.queryEnd),
    ]);

    if (currentWeekResult.error) throw currentWeekResult.error;
    if (previousWeekResult.error) throw previousWeekResult.error;

    const currentWeekOrders = (currentWeekResult.data || []).filter((order) => isInOrderWeek(order, currentWeek));
    const previousWeekOrders = (previousWeekResult.data || []).filter((order) => isInOrderWeek(order, previousWeek));

    return {
      todayOrderCount: currentWeekOrders.filter((order) =>
        orderDateKey(order) === todayStr,
      ).length,
      weekOrderCount: currentWeekOrders.length,
      currentWeekTotal: currentWeekOrders.reduce(
        (sum, order) => sum + orderSaleAmount(order),
        0,
      ),
      previousWeekTotal: previousWeekOrders.reduce(
        (sum, order) => sum + orderSaleAmount(order),
        0,
      ),
    };
  } catch (error) {
    console.error("Error al obtener estadísticas del perfil:", error);
    throw error;
  }
};
